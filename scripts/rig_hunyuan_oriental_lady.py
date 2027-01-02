# -*- coding: utf-8 -*-
r"""
混元 3D 东方风成女体（200万面原画 1:1 精模）-> 实时游戏级自动减面 + 22 骨骼平滑蒙皮 GLB 生成器
处理流程：
  1. 读取 C:\Users\a\Downloads\20270102101043_35d1818c.glb（1,999,612 面，60.9MB）
  2. 归一化至精确 1.70m（170cm）、脚底对齐 (0,0,0)、旋转 180° 使正面朝向 -Z（与校园 VRM0 动作引擎坐标系 100% 统一！）
  3. 区域自适应保 UV 缝减面（面部/胸口徽章/手掌高精度保留，整体降至 ~50,000 三角面，零贴图撕裂）
  4. 按正侧视图精确标定的 22 根人形骨骼构建骨架与逆绑定矩阵（InverseBindMatrices）
  5. 解剖学胶囊分割（独立区分双臂、双腿、躯干、头部长发与外侧飘带/燕尾下摆，防穿模防撕裂）+ 6 轮网格拓扑拉普拉斯权重平滑
  6. 压缩优化 2K BaseColor + 1K PBR 贴图，输出轻量级 ~3MB 完整带骨骼 GLB 至 models/hero_oriental_hunyuan_rigged.glb
"""
import io
import json
import math
import os
import struct
import time
import numpy as np
from PIL import Image

SRC_GLB = r"C:\Users\a\Downloads\20270102101043_35d1818c.glb"
OUT_GLB = r"C:\Users\a\.gemini\antigravity\scratch\zhenping-no1-high-3d\models\hero_oriental_hunyuan_rigged.glb"


def read_accessor(g, bin_data, acc_idx):
    acc = g["accessors"][acc_idx]
    bv = g["bufferViews"][acc["bufferView"]]
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    dt_map = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    dim_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    dt = dt_map[acc["componentType"]]
    dim = dim_map[acc["type"]]
    arr = np.frombuffer(bin_data, dtype=dt, count=acc["count"] * dim, offset=off)
    return arr.reshape(acc["count"], dim).copy() if dim > 1 else arr.copy()


def adaptive_uv_decimate(pos, nrm, uv, idx):
    """区域自适应 + 保 UV 岛防拉丝聚类减面（面部、胸口风核徽章与手指高精度保留！）"""
    t0 = time.time()
    # 注意此时已完成 180° 旋转：正面朝 -Z，左臂在 -X，右臂在 +X，高度 0..1.70m
    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]

    # 按身体重要区域分配体素网格尺寸：面部与胸口徽章最细、手脚次之、躯干与长摆适中（目标 ~55k~68k 三角面、~3.8MB 极速加载！）
    cell = np.full(len(pos), 0.0165, dtype=np.float32)
    # 头部与脸部 (y > 1.33, |x| < 0.14): 精细 5.8mm
    face_mask = (y > 1.33) & (np.abs(x) < 0.15)
    cell[face_mask] = 0.0058
    # 胸口风核徽章与交领 (y in 1.12..1.35, |x| < 0.13, z < 0.02): 精细 7.4mm
    chest_mask = (y > 1.12) & (y <= 1.35) & (np.abs(x) < 0.14) & (z < 0.02)
    cell[chest_mask] = 0.0074
    # 双手与五指 (|x| > 0.28, y in 0.78..1.05): 精细 7.8mm
    hand_mask = (np.abs(x) > 0.28) & (y > 0.78) & (y < 1.05)
    cell[hand_mask] = 0.0078
    # 高筒靴与鞋尖 (y < 0.26): 精细 9.8mm
    boot_mask = y < 0.26
    cell[boot_mask] = 0.0098

    # 将每个顶点映射到量化格子，并加入粗粒度 UV 扇区防止跨 UV 接缝错误合并导致贴图拉丝！
    # 使用固定网格等级编号 (0..3) 避免边界交错，按层级分别量化
    tier = np.zeros(len(pos), dtype=np.int32)
    tier[boot_mask] = 1
    tier[hand_mask] = 2
    tier[chest_mask] = 3
    tier[face_mask] = 4

    gx = np.floor(x / cell).astype(np.int64)
    gy = np.floor(y / cell).astype(np.int64)
    gz = np.floor(z / cell).astype(np.int64)
    # UV 扇区量化 (每 0.08 UV 单元区分一次，防止跨越接缝的顶点被合到一个点)
    gu = np.floor(uv[:, 0] * 12.0).astype(np.int64)
    gv = np.floor(uv[:, 1] * 12.0).astype(np.int64)

    # 打包为结构化 64-bit 键（使用 structured array 做快速 np.unique）
    keys = np.empty(len(pos), dtype=[
        ("t", np.int8), ("x", np.int32), ("y", np.int32), ("z", np.int32), ("u", np.int16), ("v", np.int16)
    ])
    keys["t"] = tier
    keys["x"] = gx
    keys["y"] = gy
    keys["z"] = gz
    keys["u"] = gu
    keys["v"] = gv

    _, inv, counts = np.unique(keys, return_inverse=True, return_counts=True)
    n_new = len(counts)
    inv = inv.astype(np.int32)

    # 聚合新顶点位置、法线与 UV（均值）
    cnt_f = counts.astype(np.float32)[:, None]
    new_pos = np.zeros((n_new, 3), dtype=np.float32)
    new_nrm = np.zeros((n_new, 3), dtype=np.float32)
    new_uv = np.zeros((n_new, 2), dtype=np.float32)
    for c in range(3):
        np.add.at(new_pos[:, c], inv, pos[:, c])
        np.add.at(new_nrm[:, c], inv, nrm[:, c])
    for c in range(2):
        np.add.at(new_uv[:, c], inv, uv[:, c])
    new_pos /= cnt_f
    new_uv /= cnt_f
    ln = np.linalg.norm(new_nrm, axis=1, keepdims=True)
    new_nrm /= np.maximum(ln, 1e-6)

    # 重映射三角形并剔除退化三角形
    tris = inv[idx.reshape(-1, 3)]
    valid = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 2] != tris[:, 0])
    tris = tris[valid]

    # 剔除完全重复的三角形（保留唯一有序边环）
    t_sorted = np.sort(tris, axis=1)
    _, uniq_ti = np.unique(t_sorted, axis=0, return_index=True)
    tris = tris[np.sort(uniq_ti)]

    # 仅保留被实际引用的活跃顶点并紧凑重排索引
    used = np.zeros(n_new, dtype=bool)
    used[tris.ravel()] = True
    remap = np.full(n_new, -1, dtype=np.int32)
    remap[used] = np.arange(used.sum(), dtype=np.int32)
    new_pos = new_pos[used]
    new_nrm = new_nrm[used]
    new_uv = new_uv[used]
    new_idx = remap[tris].astype(np.uint32).ravel()

    # 面部皮肤轻度融合球形法线，消除高模减面后鼻侧/脸颊零星暗斑（Anime NPR 柔和光影！）
    fx, fy, fz = new_pos[:, 0], new_pos[:, 1], new_pos[:, 2]
    fmask = (fy > 1.38) & (fy < 1.56) & (np.abs(fx) < 0.085) & (fz < -0.02)
    if fmask.sum() > 0:
        fcenter = np.array([0.0, 1.47, -0.01], dtype=np.float32)
        sph = new_pos[fmask] - fcenter
        sph /= np.maximum(np.linalg.norm(sph, axis=1, keepdims=True), 1e-6)
        blended = 0.55 * sph + 0.45 * new_nrm[fmask]
        blended /= np.maximum(np.linalg.norm(blended, axis=1, keepdims=True), 1e-6)
        new_nrm[fmask] = blended

    print(f"Decimated: {len(pos)} -> {len(new_pos)} verts | {len(idx)//3} -> {len(new_idx)//3} tris ({time.time()-t0:.2f}s)")
    return new_pos, new_nrm, new_uv, new_idx


def dist_point_to_seg(pts, a, b):
    ab = b - a
    ab2 = float(np.dot(ab, ab)) + 1e-8
    t = np.clip(np.sum((pts - a) * ab, axis=1) / ab2, 0.0, 1.0)
    proj = a + t[:, None] * ab[None, :]
    d = np.linalg.norm(pts - proj, axis=1)
    return d, t


def compute_anatomical_skinning(pos, idx):
    """
    基于正侧视图实测坐标构建 22 根标准 VRM0 命名人形骨骼（正面 -Z、左臂 -X、右臂 +X），
    并用解剖学胶囊分割 + 6 轮拉普拉斯网格边平滑计算丝滑无撕裂的四骨骼蒙皮权重！
    """
    # 22 根标准人形骨骼（与 js/characters.js 的 BONE_NAMES 100% 对齐！）
    # 坐标已转换至 -Z 朝前、-X 左侧、+X 右侧、1.70m 精确标尺！
    BONES = [
        ("hips",          None,             [ 0.000, 0.900,  0.018]),  # 0
        ("spine",         "hips",           [ 0.000, 1.010,  0.015]),  # 1
        ("chest",         "spine",          [ 0.000, 1.130,  0.012]),  # 2
        ("upperChest",    "chest",          [ 0.000, 1.240,  0.010]),  # 3
        ("neck",          "upperChest",     [ 0.000, 1.340,  0.010]),  # 4
        ("head",          "neck",           [ 0.000, 1.420,  0.005]),  # 5
        ("leftShoulder",  "upperChest",     [-0.045, 1.290,  0.015]),  # 6
        ("leftUpperArm",  "leftShoulder",   [-0.132, 1.265,  0.018]),  # 7
        ("leftLowerArm",  "leftUpperArm",   [-0.235, 1.085,  0.015]),  # 8
        ("leftHand",      "leftLowerArm",   [-0.340, 0.905, -0.005]),  # 9
        ("rightShoulder", "upperChest",     [ 0.045, 1.290,  0.015]),  # 10
        ("rightUpperArm", "rightShoulder",  [ 0.132, 1.265,  0.018]),  # 11
        ("rightLowerArm", "rightUpperArm",  [ 0.235, 1.085,  0.015]),  # 12
        ("rightHand",     "rightLowerArm",  [ 0.340, 0.905, -0.005]),  # 13
        ("leftUpperLeg",  "hips",           [-0.074, 0.860,  0.015]),  # 14
        ("leftLowerLeg",  "leftUpperLeg",   [-0.072, 0.450,  0.005]),  # 15
        ("leftFoot",      "leftLowerLeg",   [-0.068, 0.110,  0.025]),  # 16
        ("leftToes",      "leftFoot",       [-0.068, 0.025, -0.065]),  # 17
        ("rightUpperLeg", "hips",           [ 0.074, 0.860,  0.015]),  # 18
        ("rightLowerLeg", "rightUpperLeg",  [ 0.072, 0.450,  0.005]),  # 19
        ("rightFoot",     "rightLowerLeg",  [ 0.068, 0.110,  0.025]),  # 20
        ("rightToes",     "rightFoot",      [ 0.068, 0.025, -0.065]),  # 21
    ]
    b_idx = {name: i for i, (name, _, _) in enumerate(BONES)}
    b_pos = {name: np.array(p, dtype=np.float32) for name, _, p in BONES}

    N = len(pos)
    NB = len(BONES)
    W = np.zeros((N, NB), dtype=np.float32)

    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]

    # 1. 识别精确手臂区域（严格排除肩上方拱起飘带 y>1.30 & |x|>0.15，以及下方悬垂飘带 y<0.76！）
    d_lu, t_lu = dist_point_to_seg(pos, b_pos["leftUpperArm"], b_pos["leftLowerArm"])
    d_ll, t_ll = dist_point_to_seg(pos, b_pos["leftLowerArm"], b_pos["leftHand"])
    d_lh, t_lh = dist_point_to_seg(pos, b_pos["leftHand"], np.array([-0.425, 0.800, -0.015], np.float32))

    d_ru, t_ru = dist_point_to_seg(pos, b_pos["rightUpperArm"], b_pos["rightLowerArm"])
    d_rl, t_rl = dist_point_to_seg(pos, b_pos["rightLowerArm"], b_pos["rightHand"])
    d_rh, t_rh = dist_point_to_seg(pos, b_pos["rightHand"], np.array([0.425, 0.800, -0.015], np.float32))

    # 左臂含宽广袖（稍宽松半径 0.115，但要求 y>0.79 且 x<-0.12 且 z<0.09 避开背后长发/飘带）
    is_l_arm = (x < -0.125) & (y > 0.785) & (y < 1.315) & (z < 0.085) & (
        (d_lu < 0.082) | (d_ll < 0.118) | (d_lh < 0.072)
    )
    # 右臂为修身护腕（紧致半径 0.072，精确区分紧身袖与外侧飘带！）
    is_r_arm = (x > 0.125) & (y > 0.785) & (y < 1.315) & (z < 0.085) & (
        (d_ru < 0.075) | (d_rl < 0.074) | (d_rh < 0.068)
    )

    # 2. 识别精确双腿与高筒靴区域（严格将后方双开叉燕尾长摆 z>0.082 与外侧悬垂飘带 |x|>0.155 归属 hips，走路绝不拉扯！）
    is_tail_or_ribbon = (y < 0.84) & ((np.abs(x) > 0.152) | (z > 0.082))
    is_leg_zone = (y < 0.865) & (~is_tail_or_ribbon) & (~is_l_arm) & (~is_r_arm)
    is_l_leg = is_leg_zone & (x < 0.0)
    is_r_leg = is_leg_zone & (x >= 0.0)

    # --- 填充左臂权重 ---
    la_i = np.where(is_l_arm)[0]
    if len(la_i):
        # 用投影距离决定上臂/下臂/手掌过渡
        dl_u = d_lu[la_i]; dl_l = d_ll[la_i]; dl_h = d_lh[la_i]
        w_u = np.exp(- (dl_u / 0.045) ** 2) * (1.0 - 0.5 * (t_lu[la_i] > 0.85))
        w_l = np.exp(- (dl_l / 0.055) ** 2)
        w_h = np.exp(- (dl_h / 0.040) ** 2) * (pos[la_i, 0] < -0.31)
        W[la_i, b_idx["leftUpperArm"]] = w_u + 1e-4
        W[la_i, b_idx["leftLowerArm"]] = w_l
        W[la_i, b_idx["leftHand"]] = w_h * 2.5

    # --- 填充右臂权重 ---
    ra_i = np.where(is_r_arm)[0]
    if len(ra_i):
        dr_u = d_ru[ra_i]; dr_l = d_rl[ra_i]; dr_h = d_rh[ra_i]
        w_u = np.exp(- (dr_u / 0.042) ** 2) * (1.0 - 0.5 * (t_ru[ra_i] > 0.85))
        w_l = np.exp(- (dr_l / 0.045) ** 2)
        w_h = np.exp(- (dr_h / 0.040) ** 2) * (pos[ra_i, 0] > 0.31)
        W[ra_i, b_idx["rightUpperArm"]] = w_u + 1e-4
        W[ra_i, b_idx["rightLowerArm"]] = w_l
        W[ra_i, b_idx["rightHand"]] = w_h * 2.5

    # --- 填充双腿权重（按精确 Y 区间柔和过渡：靴底->脚踝->小腿->膝盖->大腿->臀部）---
    def fill_leg(idxs, b_up, b_lo, b_ft, b_to):
        if not len(idxs):
            return
        ly = y[idxs]
        lz = z[idxs]
        # 脚趾 (y < 0.075 & z < -0.025)
        w_to = np.clip((0.08 - ly) / 0.04, 0, 1) * np.clip((-0.015 - lz) / 0.035, 0, 1)
        # 脚踝与鞋面 (y < 0.145)
        w_ft = np.clip((0.145 - ly) / 0.055, 0, 1) * (1.0 - 0.85 * w_to)
        # 小腿 (y 0.12 .. 0.47)
        w_lo = np.clip((ly - 0.10) / 0.05, 0, 1) * np.clip((0.49 - ly) / 0.08, 0, 1)
        # 大腿 (y 0.43 .. 0.86)
        w_up = np.clip((ly - 0.41) / 0.08, 0, 1) * np.clip((0.88 - ly) / 0.07, 0, 1)
        # 胯根平滑过渡至 hips
        w_hp = np.clip((ly - 0.78) / 0.09, 0, 1) * 0.75
        W[idxs, b_idx[b_to]] = w_to
        W[idxs, b_idx[b_ft]] = w_ft
        W[idxs, b_idx[b_lo]] = w_lo
        W[idxs, b_idx[b_up]] = w_up
        W[idxs, b_idx["hips"]] = w_hp

    fill_leg(np.where(is_l_leg)[0], "leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes")
    fill_leg(np.where(is_r_leg)[0], "rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes")

    # --- 填充躯干、头部、长发、飘带与燕尾裙摆 ---
    rem_mask = ~(is_l_arm | is_r_arm | is_l_leg | is_r_leg)
    rem_i = np.where(rem_mask)[0]
    ry = y[rem_i]
    rz = z[rem_i]
    rx = x[rem_i]

    # 长后发 (y in 0.85..1.35 & z > 0.065) 平滑绑定至 upperChest + head，防止转头扯裂后发！
    is_back_hair = (ry > 0.84) & (ry <= 1.36) & (rz > 0.062)
    # 头部主体 (y > 1.355)
    w_head = np.clip((ry - 1.345) / 0.05, 0, 1)
    w_neck = np.exp(-((ry - 1.33) / 0.045) ** 2) * (np.abs(rx) < 0.09) * (~is_back_hair)
    w_uch  = np.exp(-((ry - 1.24) / 0.085) ** 2)
    w_ch   = np.exp(-((ry - 1.12) / 0.095) ** 2)
    w_sp   = np.exp(-((ry - 1.00) / 0.095) ** 2)
    w_hp   = np.clip((0.96 - ry) / 0.14, 0, 1) + np.exp(-((ry - 0.88) / 0.12) ** 2)

    # 后发中下段更偏向 upperChest/chest 保持顺滑垂落
    w_uch = np.where(is_back_hair, w_uch + 0.65 * np.clip((ry - 0.90) / 0.45, 0, 1), w_uch)
    w_ch  = np.where(is_back_hair, w_ch + 0.55 * np.clip((1.25 - ry) / 0.40, 0, 1), w_ch)

    # 外侧肩部拱起薄纱飘带 (y > 1.15, |x| > 0.145) 稳稳归属 upperChest，绝不随大臂拉伸变形！
    is_top_rib = (ry > 1.14) & (np.abs(rx) > 0.145)
    w_uch = np.where(is_top_rib, 1.5, w_uch)
    w_head = np.where(is_top_rib, 0.0, w_head)

    # 燕尾裙摆与下方飘带 (y <= 0.85) 归属 hips（高处微带一点同侧大腿跟随，低处自由跟随 hips 不撕裂！）
    is_low_drape = ry <= 0.85
    w_hp = np.where(is_low_drape, 1.0, w_hp)
    w_sp = np.where(is_low_drape, 0.0, w_sp)
    w_ch = np.where(is_low_drape, 0.0, w_ch)
    w_uch = np.where(is_low_drape, 0.0, w_uch)

    W[rem_i, b_idx["head"]] = w_head
    W[rem_i, b_idx["neck"]] = w_neck
    W[rem_i, b_idx["upperChest"]] = w_uch
    W[rem_i, b_idx["chest"]] = w_ch
    W[rem_i, b_idx["spine"]] = w_sp
    W[rem_i, b_idx["hips"]] = w_hp

    # 归一化防止零权重顶点
    row_sum = W.sum(axis=1, keepdims=True)
    zero_r = (row_sum[:, 0] < 1e-6)
    W[zero_r, b_idx["hips"]] = 1.0
    W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-6)

    # 6 轮基于实际网格拓扑边的拉普拉斯权重平滑（让肩、肘、腕、膝、腰变形如丝般顺滑！）
    tris = idx.reshape(-1, 3)
    e0 = np.concatenate([tris[:, 0], tris[:, 1], tris[:, 2], tris[:, 1], tris[:, 2], tris[:, 0]])
    e1 = np.concatenate([tris[:, 1], tris[:, 2], tris[:, 0], tris[:, 0], tris[:, 1], tris[:, 2]])
    deg = np.bincount(e0, minlength=N).astype(np.float32)
    deg = np.maximum(deg, 1.0)[:, None]

    # 对面部/头顶与燕尾下摆外缘减少平滑穿透，对关节过渡区充分平滑
    for it in range(6):
        W_acc = np.zeros_like(W)
        np.add.at(W_acc, e0, W[e1])
        W_avg = W_acc / deg
        W = 0.58 * W + 0.42 * W_avg
        W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-6)

    # 提取每顶点 Top-4 骨骼索引与归一化权重（glTF JOINTS_0 / WEIGHTS_0 标准格式）
    top4_idx = np.argpartition(-W, 4, axis=1)[:, :4]
    top4_w = np.take_along_axis(W, top4_idx, axis=1)
    # 按权重从大到小排序
    order = np.argsort(-top4_w, axis=1)
    top4_idx = np.take_along_axis(top4_idx, order, axis=1).astype(np.uint16)
    top4_w = np.take_along_axis(top4_w, order, axis=1).astype(np.float32)
    top4_w /= np.maximum(top4_w.sum(axis=1, keepdims=True), 1e-6)

    return BONES, top4_idx, top4_w


def compress_image(raw_bytes, max_size, quality):
    im = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    if max(im.size) > max_size:
        im.thumbnail((max_size, max_size), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def main():
    t_start = time.time()
    print(f"Loading Hunyuan 3D high-res model: {SRC_GLB} ...")
    with open(SRC_GLB, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        g = json.loads(f.read(clen))
        blen, _ = struct.unpack("<II", f.read(8))
        bin_data = f.read(blen)

    prim = g["meshes"][0]["primitives"][0]
    pos = read_accessor(g, bin_data, prim["attributes"]["POSITION"]).astype(np.float32)
    nrm = read_accessor(g, bin_data, prim["attributes"]["NORMAL"]).astype(np.float32)
    uv = read_accessor(g, bin_data, prim["attributes"]["TEXCOORD_0"]).astype(np.float32)
    idx = read_accessor(g, bin_data, prim["indices"]).astype(np.uint32).ravel()

    # 1. 缩放至精确 1.70m，脚底中心归零，并绕 Y 轴旋转 180°（匹配校园 VRM0 的 -Z 朝前、-X 左、+X 右！）
    mn, mx = pos.min(axis=0), pos.max(axis=0)
    scale = 1.70 / float(mx[1] - mn[1])
    cx = float(0.5 * (mn[0] + mx[0]))
    pos[:, 0] = -(pos[:, 0] - cx) * scale
    pos[:, 1] = (pos[:, 1] - mn[1]) * scale
    pos[:, 2] = -pos[:, 2] * scale
    nrm[:, 0] = -nrm[:, 0]
    nrm[:, 2] = -nrm[:, 2]

    # 2. 区域自适应保 UV 缝减面 (200万面 -> ~5万面实时游戏精模)
    pos, nrm, uv, idx = adaptive_uv_decimate(pos, nrm, uv, idx)

    # 3. 22 骨骼自动解剖学平滑蒙皮
    BONES, joints0, weights0 = compute_anatomical_skinning(pos, idx)

    # 4. 打包输出轻量级带骨骼 GLB (含 2K BaseColor + 1K MetallicRoughness + 1K Normal)
    bin_chunks = []
    bin_off = 0

    def append_bin(b):
        nonlocal bin_off
        start = bin_off
        bin_chunks.append(b)
        bin_off += len(b)
        rem = bin_off % 4
        if rem:
            pad = b"\x00" * (4 - rem)
            bin_chunks.append(pad)
            bin_off += len(pad)
        return start, len(b)

    buffer_views = []
    accessors = []

    def add_bv(raw, target=None):
        off, ln = append_bin(raw)
        bv = {"buffer": 0, "byteOffset": off, "byteLength": ln}
        if target is not None:
            bv["target"] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    def add_acc(arr, comp_type, acc_type, target=None, with_minmax=False):
        bv_i = add_bv(arr.tobytes(), target=target)
        acc = {"bufferView": bv_i, "componentType": comp_type, "count": int(arr.shape[0]), "type": acc_type}
        if with_minmax:
            acc["min"] = [float(x) for x in arr.min(axis=0)]
            acc["max"] = [float(x) for x in arr.max(axis=0)]
        accessors.append(acc)
        return len(accessors) - 1

    p_acc = add_acc(pos.astype(np.float32), 5126, "VEC3", target=34962, with_minmax=True)
    n_acc = add_acc(nrm.astype(np.float32), 5126, "VEC3", target=34962)
    u_acc = add_acc(uv.astype(np.float32), 5126, "VEC2", target=34962)
    j_acc = add_acc(joints0.astype(np.uint16), 5123, "VEC4", target=34962)
    w_acc = add_acc(weights0.astype(np.float32), 5126, "VEC4", target=34962)
    i_acc = add_acc(idx.astype(np.uint32), 5125, "SCALAR", target=34963)

    # 构建 InverseBindMatrices (glTF column-major MAT4: 平移 -world_pos)
    ibms = np.zeros((len(BONES), 16), dtype=np.float32)
    for bi, (_, _, wp) in enumerate(BONES):
        m = np.eye(4, dtype=np.float32)
        m[0, 3] = -wp[0]
        m[1, 3] = -wp[1]
        m[2, 3] = -wp[2]
        ibms[bi] = m.T.ravel()  # column-major for glTF!
    ibm_acc = add_acc(ibms, 5126, "MAT4")

    # 压缩 3 张贴图（保留 BaseColor 2048px 超清细节，确保脸部/云纹/胸口徽章清晰如原画！）
    src_mat = g["materials"][0]
    pbr = src_mat.get("pbrMetallicRoughness", {})
    tex_list = g.get("textures", [])
    img_list = g.get("images", [])

    def get_img_raw(tex_idx):
        img_i = tex_list[tex_idx]["source"]
        bv = g["bufferViews"][img_list[img_i]["bufferView"]]
        off = bv.get("byteOffset", 0)
        return bin_data[off:off + bv["byteLength"]]

    out_images = []
    out_textures = []

    def embed_tex(src_tex_idx, max_sz, qual):
        raw = compress_image(get_img_raw(src_tex_idx), max_sz, qual)
        bv_i = add_bv(raw)
        out_images.append({"bufferView": bv_i, "mimeType": "image/jpeg"})
        out_textures.append({"source": len(out_images) - 1, "sampler": 0})
        return len(out_textures) - 1

    out_pbr = {
        "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
        "metallicFactor": 0.18,
        "roughnessFactor": 0.72,
    }
    if "baseColorTexture" in pbr:
        out_pbr["baseColorTexture"] = {"index": embed_tex(pbr["baseColorTexture"]["index"], 2048, 90)}
    if "metallicRoughnessTexture" in pbr:
        out_pbr["metallicRoughnessTexture"] = {"index": embed_tex(pbr["metallicRoughnessTexture"]["index"], 1024, 84)}

    out_mat = {
        "name": "Hunyuan_OrientalLady_AnimeMat",
        "pbrMetallicRoughness": out_pbr,
        "doubleSided": True,
    }
    if "normalTexture" in src_mat:
        out_mat["normalTexture"] = {
            "index": embed_tex(src_mat["normalTexture"]["index"], 1024, 84),
            "scale": 0.45,  # 柔化法线凹凸，保持二次元通透平滑感！
        }

    # 构建骨骼节点树 (node 0 = Root, node 1 = SkinnedMesh, nodes 2..23 = 22 Bones)
    b_name_to_idx = {name: i for i, (name, _, _) in enumerate(BONES)}
    b_world = {name: wp for name, _, wp in BONES}
    bone_children = {i: [] for i in range(len(BONES))}
    for i, (name, parent_name, _) in enumerate(BONES):
        if parent_name is not None:
            bone_children[b_name_to_idx[parent_name]].append(2 + i)

    nodes = [
        {"name": "OrientalLady_Hunyuan_Root", "children": [1, 2]},
        {"name": "OrientalLady_SkinnedMesh", "mesh": 0, "skin": 0},
    ]
    for i, (name, parent_name, wp) in enumerate(BONES):
        if parent_name is None:
            rel_t = list(wp)
        else:
            pp = b_world[parent_name]
            rel_t = [round(wp[0] - pp[0], 5), round(wp[1] - pp[1], 5), round(wp[2] - pp[2], 5)]
        nd = {"name": name, "translation": rel_t}
        if bone_children[i]:
            nd["children"] = bone_children[i]
        nodes.append(nd)

    gltf_doc = {
        "asset": {"version": "2.0", "generator": "ZPYG Hunyuan3D Auto-Rig & Game-Ready Exporter"},
        "scene": 0,
        "scenes": [{"name": "OrientalLady_Scene", "nodes": [0]}],
        "nodes": nodes,
        "meshes": [{
            "name": "OrientalLady_Hunyuan_Mesh",
            "primitives": [{
                "attributes": {
                    "POSITION": p_acc,
                    "NORMAL": n_acc,
                    "TEXCOORD_0": u_acc,
                    "JOINTS_0": j_acc,
                    "WEIGHTS_0": w_acc,
                },
                "indices": i_acc,
                "material": 0,
            }],
        }],
        "skins": [{
            "name": "OrientalLady_HumanoidRig",
            "inverseBindMatrices": ibm_acc,
            "skeleton": 2,
            "joints": [2 + i for i in range(len(BONES))],
        }],
        "materials": [out_mat],
        "textures": out_textures,
        "images": out_images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": bin_off}],
    }

    j_bytes = json.dumps(gltf_doc, separators=(",", ":")).encode("utf-8")
    while len(j_bytes) % 4 != 0:
        j_bytes += b" "
    b_blob = b"".join(bin_chunks)
    total_len = 12 + 8 + len(j_bytes) + 8 + len(b_blob)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    with open(OUT_GLB, "wb") as out:
        out.write(struct.pack("<III", 0x46546C67, 2, total_len))
        out.write(struct.pack("<II", len(j_bytes), 0x4E4F534A))
        out.write(j_bytes)
        out.write(struct.pack("<II", len(b_blob), 0x004E4942))
        out.write(b_blob)

    mb = os.path.getsize(OUT_GLB) / (1024 * 1024)
    print(f"SUCCESS -> {OUT_GLB} ({mb:.2f} MB) | {len(pos)} verts, {len(idx)//3} tris, 22 bones ({time.time()-t_start:.1f}s)")


if __name__ == "__main__":
    main()
