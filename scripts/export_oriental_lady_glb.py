# -*- coding: utf-8 -*-
"""
镇平一高 3D 校园 · 东方风成女体「青霄仙子」独立 GLB 导出脚本
规范标准：
  - 7 头身东方成女体，实际物理高度精确 1.70m (170cm)，脚底中心对齐世界原点 (0, 0, 0)
  - 坐标系：Y 轴朝上、角色正面朝向 +Z（glTF 2.0 / Unity / Blender 通用标准）
  - 基础姿态：标准 A-Pose（双臂自然下垂约 38°，手指舒展）
  - 面部法线：对 Head_Face 皮肤网格执行球形平滑法线混合（消除鼻侧/脸颊写实脏阴影）
  - 独立 7 部件规范拆件命名：Head_Face, Hair, Body, Outfit_Top, Outfit_Bottom, Shoes, Accessories
  - 实时游戏级总面数控制在 35,000 ~ 55,000 三角面，内嵌 5 张东方青白鎏金三渲二贴图
"""
import io
import json
import math
import os
import struct
import numpy as np
from PIL import Image

ROOT = r"C:\Users\a\.gemini\antigravity\scratch\zhenping-no1-high-3d"
SRC_VRM = os.path.join(ROOT, "models", "hero_girl_v2.vrm")
TEX_DIR = os.path.join(ROOT, "textures")
OUT_GLB = os.path.join(ROOT, "models", "oriental_lady_7parts.glb")


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], dtype=np.float32)


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], dtype=np.float32)


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float32)


def euler_xyz(rx, ry, rz):
    return rot_x(rx) @ rot_y(ry) @ rot_z(rz)


def read_accessor(g, bin_data, acc_idx):
    acc = g["accessors"][acc_idx]
    bv = g["bufferViews"][acc["bufferView"]]
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    ctype = acc["componentType"]
    dtype_map = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    dim_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    dt = dtype_map[ctype]
    dim = dim_map[acc["type"]]
    stride = bv.get("byteStride", 0)
    count = acc["count"]
    elem_bytes = np.dtype(dt).itemsize * dim
    if stride and stride != elem_bytes:
        raw = np.frombuffer(bin_data, dtype=np.uint8, count=stride * count, offset=off).reshape(count, stride)
        arr = np.frombuffer(raw[:, :elem_bytes].tobytes(), dtype=dt).reshape(count, dim)
    else:
        arr = np.frombuffer(bin_data, dtype=dt, count=count * dim, offset=off).reshape(count, dim)
    return arr.copy()


def build_cylinder_mesh(r_top, r_bot, h, segs=24, rings=8, open_ended=False):
    verts, norms, uvs, idx = [], [], [], []
    for ir in range(rings + 1):
        v = ir / rings
        y = (0.5 - v) * h
        r = r_top * (1 - v) + r_bot * v
        for iseg in range(segs + 1):
            u = iseg / segs
            ang = u * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            verts.append([r * ca, y, r * sa])
            norms.append([ca, 0.0, sa])
            uvs.append([u, v])
    stride = segs + 1
    for ir in range(rings):
        for iseg in range(segs):
            a = ir * stride + iseg
            b = a + 1
            c = a + stride
            d = c + 1
            idx.extend([a, c, b, b, c, d])
    if not open_ended:
        # top cap
        tc = len(verts)
        verts.append([0, h * 0.5, 0]); norms.append([0, 1, 0]); uvs.append([0.5, 0.5])
        for iseg in range(segs):
            a = iseg
            b = iseg + 1
            idx.extend([tc, b, a])
        # bottom cap
        bc = len(verts)
        verts.append([0, -h * 0.5, 0]); norms.append([0, -1, 0]); uvs.append([0.5, 0.5])
        base = rings * stride
        for iseg in range(segs):
            a = base + iseg
            b = base + iseg + 1
            idx.extend([bc, a, b])
    return np.array(verts, np.float32), np.array(norms, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32)


def build_uv_sphere(radius, u_segs=20, v_segs=14):
    verts, norms, uvs, idx = [], [], [], []
    for iv in range(v_segs + 1):
        v = iv / v_segs
        phi = v * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        for iu in range(u_segs + 1):
            u = iu / u_segs
            th = u * math.pi * 2.0
            nx, ny, nz = sp * math.cos(th), cp, sp * math.sin(th)
            verts.append([nx * radius, ny * radius, nz * radius])
            norms.append([nx, ny, nz])
            uvs.append([u, v])
    stride = u_segs + 1
    for iv in range(v_segs):
        for iu in range(u_segs):
            a = iv * stride + iu
            b = a + 1
            c = a + stride
            d = c + 1
            idx.extend([a, c, b, b, c, d])
    return np.array(verts, np.float32), np.array(norms, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32)


def build_ribbon_panel(w_top, w_bot, length, thickness=0.005, seg_y=16, seg_x=6, tip_len=0.08, arch_z=0.03):
    """生成带立体双面厚度的柔顺曲面燕尾/飘带网格（零单面片）"""
    verts, norms, uvs, idx = [], [], [], []
    for side in [1.0, -1.0]:
        base = len(verts)
        for iy in range(seg_y + 1):
            v = iy / seg_y
            y = -v * length
            if v > 0.82 and tip_len > 0:
                t_tip = (v - 0.82) / 0.18
                w = (w_top * (1 - v) + w_bot * v) * (1.0 - t_tip * 0.92)
                y -= t_tip * tip_len
            else:
                w = w_top * (1 - v) + w_bot * v
            z_curve = math.sin(v * math.pi) * arch_z + side * (thickness * 0.5)
            for ix in range(seg_x + 1):
                u = ix / seg_x
                x = (u - 0.5) * w
                verts.append([x, y, z_curve])
                norms.append([0.0, 0.0, side])
                uvs.append([u, v])
        stride = seg_x + 1
        for iy in range(seg_y):
            for ix in range(seg_x):
                a = base + iy * stride + ix
                b = a + 1
                c = a + stride
                d = c + 1
                if side > 0:
                    idx.extend([a, c, b, b, c, d])
                else:
                    idx.extend([a, b, c, b, d, c])
    return np.array(verts, np.float32), np.array(norms, np.float32), np.array(uvs, np.float32), np.array(idx, np.uint32)


def xform_mesh(v, n, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    R = euler_xyz(*rot)
    vs = v * np.array(scale, dtype=np.float32)
    v2 = (vs @ R.T) + np.array(pos, dtype=np.float32)
    n2 = n @ R.T
    ln = np.linalg.norm(n2, axis=1, keepdims=True)
    n2 = n2 / np.maximum(ln, 1e-6)
    return v2.astype(np.float32), n2.astype(np.float32)


def main():
    with open(SRC_VRM, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        g = json.loads(f.read(clen))
        blen, _ = struct.unpack("<II", f.read(8))
        bin_data = f.read(blen)

    nodes = g["nodes"]
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i
    hb = {b["bone"]: b["node"] for b in g["extensions"]["VRM"]["humanoid"]["humanBones"]}

    # 1. Compute bind pose world positions & A-Pose (38 deg downward arms + 7-head scale 0.915 on head) skinning matrices
    skin = g["skins"][0]
    joints = skin["joints"]
    ibm = read_accessor(g, bin_data, skin["inverseBindMatrices"]).reshape(-1, 4, 4)
    # glTF stores column-major MAT4 -> transpose to row-major for numpy matrix multiply
    ibm = np.transpose(ibm, (0, 2, 1))

    # A-Pose bone rotations in VRM0 space (-X=left, +X=right, -Z=front):
    # Arm 38 deg down from horizontal T-pose => 52 deg (~0.907 rad) rotation from horizontal? Wait:
    # "双臂自然下垂约 35°~40°" from torso vertical (i.e., 38° away from body = 52° below horizontal T-pose = 0.91 rad)!
    a_pose = {
        "leftShoulder": (0.0, 0.0, 0.08),
        "rightShoulder": (0.0, 0.0, -0.08),
        "leftUpperArm": (-0.04, 0.0, 0.88),
        "rightUpperArm": (-0.04, 0.0, -0.88),
        "leftLowerArm": (-0.04, -0.10, 0.0),
        "rightLowerArm": (-0.04, 0.10, 0.0),
        "leftUpperLeg": (0.0, 0.0, -0.045),
        "rightUpperLeg": (0.0, 0.0, 0.045),
        "leftFoot": (0.0, 0.0, 0.045),
        "rightFoot": (0.0, 0.0, -0.045),
    }

    node_world = {}

    def get_world_mat(idx):
        if idx in node_world:
            return node_world[idx]
        n = nodes[idx]
        t = n.get("translation", [0.0, 0.0, 0.0])
        bname = next((k for k, v in hb.items() if v == idx), None)
        M = np.eye(4, dtype=np.float32)
        if bname in a_pose:
            M[:3, :3] = euler_xyz(*a_pose[bname])
        if bname == "head":
            M[:3, :3] *= 0.915  # 7-head adult-woman proportion!
        M[:3, 3] = t
        if idx in parent:
            W = get_world_mat(parent[idx]) @ M
        else:
            W = M
        node_world[idx] = W
        return W

    skin_mats = np.zeros((len(joints), 4, 4), dtype=np.float32)
    for ji, jnode in enumerate(joints):
        skin_mats[ji] = get_world_mat(jnode) @ ibm[ji]

    def skin_primitive(pos, nrm, j_idx, weights):
        N = pos.shape[0]
        pos_h = np.concatenate([pos, np.ones((N, 1), dtype=np.float32)], axis=1)
        out_p = np.zeros((N, 3), dtype=np.float32)
        out_n = np.zeros((N, 3), dtype=np.float32)
        for k in range(4):
            w = weights[:, k:k + 1]
            mats = skin_mats[j_idx[:, k]]
            out_p += w * np.einsum("nij,nj->ni", mats[:, :3, :], pos_h)
            out_n += w * np.einsum("nij,nj->ni", mats[:, :3, :3], nrm)
        ln = np.linalg.norm(out_n, axis=1, keepdims=True)
        out_n /= np.maximum(ln, 1e-6)
        return out_p, out_n

    # 2. Extract and classify all primitives from VRM into the 7 strict spec meshes
    # Rotate 180 deg around Y so character faces +Z (glTF standard front)
    R_front = rot_y(math.pi)
    buckets = {k: [] for k in ["Head_Face", "Hair", "Body", "Outfit_Top", "Outfit_Bottom", "Shoes", "Accessories"]}

    # Map original material name -> (bucket_name, override_tex_key)
    mat_names = [m.get("name", "") for m in g["materials"]]
    all_positions = []

    for m_idx, mesh in enumerate(g["meshes"]):
        mname = mesh.get("name", "")
        for p in mesh["primitives"]:
            mat_i = p.get("material", 0)
            mn = mat_names[mat_i]
            if "AccessoryNeck" in mn:
                continue  # Hide schoolgirl ribbon bow!

            pos = read_accessor(g, bin_data, p["attributes"]["POSITION"])
            nrm = read_accessor(g, bin_data, p["attributes"]["NORMAL"])
            uv = read_accessor(g, bin_data, p["attributes"]["TEXCOORD_0"])
            idx = read_accessor(g, bin_data, p["indices"]).reshape(-1).astype(np.uint32)

            if "JOINTS_0" in p["attributes"] and "WEIGHTS_0" in p["attributes"]:
                ji = read_accessor(g, bin_data, p["attributes"]["JOINTS_0"]).astype(np.int32)
                wt = read_accessor(g, bin_data, p["attributes"]["WEIGHTS_0"]).astype(np.float32)
                pos, nrm = skin_primitive(pos, nrm, ji, wt)

            # Rotate to face +Z
            pos = pos @ R_front.T
            nrm = nrm @ R_front.T
            all_positions.append(pos)

            # Spherical Normal Blending on Head_Face skin (Anime NPR zero-dirty-shadow standard!)
            if m_idx == 0:
                bucket = "Head_Face"
                if "Face_00_SKIN" in mn:
                    face_center = np.array([0.0, 1.485, 0.015], dtype=np.float32)
                    sph_n = pos - face_center
                    sph_n /= np.maximum(np.linalg.norm(sph_n, axis=1, keepdims=True), 1e-6)
                    # Blend 72% spherical normal + 28% surface normal for crisp cel-shaded anime cheeks/nose
                    nrm = 0.72 * sph_n + 0.28 * nrm
                    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)
            elif m_idx == 2:
                bucket = "Hair"
            else:
                if "Tops" in mn:
                    bucket = "Outfit_Top"
                elif "Bottoms" in mn:
                    bucket = "Outfit_Bottom"
                elif "Shoes" in mn:
                    bucket = "Shoes"
                else:
                    bucket = "Body"

            buckets[bucket].append({
                "pos": pos, "nrm": nrm, "uv": uv, "idx": idx, "src_mat": mat_i, "mat_name": mn
            })

    # 3. Add sculpted 3D Oriental Adult-Woman parts into Outfit_Top, Outfit_Bottom & Accessories
    # Helper to transform bone-local coords into +Z-facing A-Pose world coords
    def bone_to_front(bname, v, n, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        v1, n1 = xform_mesh(v, n, pos=pos, rot=rot, scale=scale)
        W = get_world_mat(hb[bname])
        vh = np.concatenate([v1, np.ones((v1.shape[0], 1), dtype=np.float32)], axis=1)
        vw = (vh @ W.T)[:, :3] @ R_front.T
        nw = (n1 @ W[:3, :3].T) @ R_front.T
        nw /= np.maximum(np.linalg.norm(nw, axis=1, keepdims=True), 1e-6)
        return vw.astype(np.float32), nw.astype(np.float32)

    def add_part(bucket, mat_key, bname, mesh_tuple, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        v, n, u, ix = mesh_tuple
        vw, nw = bone_to_front(bname, v, n, pos=pos, rot=rot, scale=scale)
        buckets[bucket].append({"pos": vw, "nrm": nw, "uv": u, "idx": ix, "custom_mat": mat_key})

    # 3A. Chest Core Elemental Vision Emblem (胸口风元素神之眼立体徽章 -> Accessories)
    add_part("Accessories", "GOLD", "upperChest", build_cylinder_mesh(0.036, 0.041, 0.012, segs=8, rings=2),
             pos=(0, 0.052, -0.097), rot=(math.pi * 0.5 - 0.16, 0, math.pi / 8))
    add_part("Accessories", "JADE_GLOW", "upperChest", build_uv_sphere(0.023, u_segs=20, v_segs=14),
             pos=(0, 0.052, -0.104), rot=(-0.16, 0, 0), scale=(1.0, 1.12, 0.48))
    for i in range(4):
        a = i * math.pi * 0.5
        add_part("Accessories", "GOLD", "upperChest", build_cylinder_mesh(0.002, 0.009, 0.022, segs=8, rings=2),
                 pos=(math.sin(a) * 0.038, 0.052 + math.cos(a) * 0.038, -0.100), rot=(-0.16, 0, -a))

    # 3B. Gold-Jade Phoenix Crown & Hairpin + Earrings (Accessories)
    add_part("Accessories", "JADE_GLOW", "head", build_uv_sphere(0.018, 16, 12),
             pos=(0, 0.233, 0.003), scale=(0.9, 1.3, 0.6))
    add_part("Accessories", "GOLD", "head", build_cylinder_mesh(0.0032, 0.0022, 0.27, segs=12, rings=4),
             pos=(0.01, 0.231, 0.015), rot=(0, 0, math.pi * 0.44))
    add_part("Accessories", "JADE_GLOW", "head", build_uv_sphere(0.0085, 12, 10),
             pos=(-0.126, 0.219, 0.015), scale=(0.8, 1.4, 0.8))
    for side in [-1, 1]:
        add_part("Accessories", "JADE_GLOW", "head", build_uv_sphere(0.008, 12, 10),
                 pos=(side * 0.084, 0.004, -0.015), scale=(0.65, 1.55, 0.65))

    # 3C. Waist Jade Buckle & Tassel + Twin Celestial Ribbons (Accessories)
    add_part("Accessories", "GOLD", "hips", build_cylinder_mesh(0.030, 0.032, 0.012, segs=8, rings=2),
             pos=(-0.025, 0.095, -0.136), rot=(math.pi * 0.5, 0, 0))
    add_part("Accessories", "JADE_GLOW", "hips", build_uv_sphere(0.016, 14, 10),
             pos=(-0.025, 0.095, -0.143), scale=(1.0, 1.0, 0.55))
    add_part("Accessories", "TEAL_SILK", "hips", build_cylinder_mesh(0.009, 0.018, 0.14, segs=14, rings=4),
             pos=(-0.025, -0.025, -0.144))
    for side in [-1, 1]:
        add_part("Accessories", "RIBBON_CYAN", "upperChest",
                 build_ribbon_panel(0.048, 0.068, 0.62, thickness=0.004, seg_y=18, seg_x=6, tip_len=0.07, arch_z=0.05),
                 pos=(side * 0.25, 0.04, 0.02), rot=(0.06, side * 0.42, -side * 0.14))

    # 3D. Asymmetric Left Wide Silk Sleeve & Right Fitted Bracer (Outfit_Top)
    add_part("Outfit_Top", "IVORY_SILK", "leftLowerArm",
             build_cylinder_mesh(0.102, 0.044, 0.21, segs=24, rings=8, open_ended=False),
             pos=(-0.115, -0.010, 0), rot=(0, 0, math.pi * 0.5))
    add_part("Outfit_Top", "TEAL_DARK", "leftLowerArm",
             build_cylinder_mesh(0.106, 0.088, 0.055, segs=24, rings=4, open_ended=False),
             pos=(-0.195, -0.014, 0), rot=(0, 0, math.pi * 0.5))
    add_part("Outfit_Top", "TEAL_DARK", "rightLowerArm",
             build_cylinder_mesh(0.037, 0.045, 0.185, segs=20, rings=6, open_ended=False),
             pos=(0.110, 0, 0), rot=(0, 0, -math.pi * 0.5))
    add_part("Outfit_Top", "GOLD", "rightLowerArm",
             build_cylinder_mesh(0.041, 0.041, 0.020, segs=20, rings=2),
             pos=(0.192, 0, 0), rot=(0, 0, -math.pi * 0.5))

    # 3E. Layered Split Swallowtail Robe Panels (Outfit_Bottom)
    add_part("Outfit_Bottom", "TEAL_DARK", "hips",
             build_ribbon_panel(0.095, 0.135, 0.34, thickness=0.005, seg_y=14, seg_x=6, tip_len=0.08, arch_z=-0.025),
             pos=(-0.025, 0.065, -0.142), rot=(-0.15, 0.14, -0.04))
    add_part("Outfit_Bottom", "IVORY_SILK", "hips",
             build_ribbon_panel(0.11, 0.18, 0.42, thickness=0.005, seg_y=16, seg_x=6, tip_len=0.09, arch_z=0.03),
             pos=(-0.165, 0.055, -0.01), rot=(0.0, -math.pi * 0.5, -0.22))
    add_part("Outfit_Bottom", "IVORY_SILK", "hips",
             build_ribbon_panel(0.11, 0.18, 0.42, thickness=0.005, seg_y=16, seg_x=6, tip_len=0.09, arch_z=0.03),
             pos=(0.165, 0.055, -0.01), rot=(0.0, math.pi * 0.5, 0.22))
    add_part("Outfit_Bottom", "TEAL_SILK", "hips",
             build_ribbon_panel(0.125, 0.185, 0.62, thickness=0.005, seg_y=18, seg_x=6, tip_len=0.14, arch_z=0.04),
             pos=(-0.095, 0.060, 0.125), rot=(0.20, -0.26, -0.12))
    add_part("Outfit_Bottom", "TEAL_SILK", "hips",
             build_ribbon_panel(0.125, 0.185, 0.62, thickness=0.005, seg_y=18, seg_x=6, tip_len=0.14, arch_z=0.04),
             pos=(0.095, 0.060, 0.125), rot=(0.20, 0.26, 0.12))

    # 4. Normalize exact height to 1.70m (170cm) and align feet bottom center to World Origin (0, 0, 0)!
    all_v = np.vstack(all_positions)
    min_y, max_y = float(all_v[:, 1].min()), float(all_v[:, 1].max())
    cx = float(0.5 * (all_v[:, 0].min() + all_v[:, 0].max()))
    cz = float(0.5 * (all_v[:, 2].min() + all_v[:, 2].max()))
    scale_170 = 1.70 / max(max_y - min_y, 0.5)

    for bname, plist in buckets.items():
        for p in plist:
            p["pos"] = (p["pos"] - np.array([cx, min_y, cz], dtype=np.float32)) * scale_170

    # 5. Build clean self-contained GLB binary & JSON
    bin_chunks = []
    bin_offset = 0

    def append_bytes(data_bytes, pad_align=4):
        nonlocal bin_offset
        start = bin_offset
        bin_chunks.append(data_bytes)
        bin_offset += len(data_bytes)
        rem = bin_offset % pad_align
        if rem:
            pad = b"\x00" * (pad_align - rem)
            bin_chunks.append(pad)
            bin_offset += len(pad)
        return start, len(data_bytes)

    buffer_views = []
    accessors = []
    images = []
    textures = []
    materials = []

    def add_bv(data_bytes, target=None):
        off, length = append_bytes(data_bytes)
        bv = {"buffer": 0, "byteOffset": off, "byteLength": length}
        if target is not None:
            bv["target"] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    def add_acc(arr, comp_type, acc_type, target=None, with_minmax=False):
        raw = arr.tobytes()
        bv_i = add_bv(raw, target=target)
        acc = {
            "bufferView": bv_i,
            "componentType": comp_type,
            "count": int(arr.shape[0]),
            "type": acc_type,
        }
        if with_minmax:
            acc["min"] = [float(x) for x in arr.min(axis=0)]
            acc["max"] = [float(x) for x in arr.max(axis=0)]
        accessors.append(acc)
        return len(accessors) - 1

    # Embed textures: reuse source VRM textures except replace our 5 custom Oriental textures!
    override_tex_files = {
        9: os.path.join(TEX_DIR, "oriental_iris.png"),
        15: os.path.join(TEX_DIR, "oriental_body.png"),
        17: os.path.join(TEX_DIR, "oriental_tops.png"),
        20: os.path.join(TEX_DIR, "oriental_bottoms.png"),
        21: os.path.join(TEX_DIR, "oriental_shoes.png"),
    }

    src_tex_to_new = {}

    def ensure_tex(src_tex_idx):
        if src_tex_idx in src_tex_to_new:
            return src_tex_to_new[src_tex_idx]
        if src_tex_idx in override_tex_files:
            with open(override_tex_files[src_tex_idx], "rb") as tf:
                img_bytes = tf.read()
            mime = "image/png"
        else:
            img_idx = g["textures"][src_tex_idx]["source"]
            img_info = g["images"][img_idx]
            bv = g["bufferViews"][img_info["bufferView"]]
            off = bv.get("byteOffset", 0)
            img_bytes = bin_data[off:off + bv["byteLength"]]
            mime = img_info.get("mimeType", "image/png")
        bv_i = add_bv(img_bytes)
        images.append({"bufferView": bv_i, "mimeType": mime})
        textures.append({"source": len(images) - 1, "sampler": 0})
        tid = len(textures) - 1
        src_tex_to_new[src_tex_idx] = tid
        return tid

    src_mat_to_new = {}

    def ensure_src_mat(src_mi):
        if src_mi in src_mat_to_new:
            return src_mat_to_new[src_mi]
        sm = g["materials"][src_mi]
        mn = sm.get("name", f"Mat_{src_mi}")
        pbr = sm.get("pbrMetallicRoughness", {})
        new_pbr = {
            "baseColorFactor": list(pbr.get("baseColorFactor", [1, 1, 1, 1])),
            "metallicFactor": 0.0,
            "roughnessFactor": 0.85,
        }
        if "HairBack" in mn or "Hair_00_HAIR_01" in mn:
            new_pbr["baseColorFactor"] = [0.086, 0.149, 0.180, 1.0]
            new_pbr["roughnessFactor"] = 0.55
        if "Eye" in mn:
            new_pbr["roughnessFactor"] = 0.18
        if "baseColorTexture" in pbr:
            new_pbr["baseColorTexture"] = {"index": ensure_tex(pbr["baseColorTexture"]["index"])}
        nm = {
            "name": f"Toon_{mn}",
            "pbrMetallicRoughness": new_pbr,
            "doubleSided": True,
        }
        if sm.get("alphaMode") in ("MASK", "BLEND"):
            nm["alphaMode"] = sm["alphaMode"]
            if "alphaCutoff" in sm:
                nm["alphaCutoff"] = sm["alphaCutoff"]
        materials.append(nm)
        mid = len(materials) - 1
        src_mat_to_new[src_mi] = mid
        return mid

    custom_mats_def = {
        "GOLD": {"name": "Toon_Metal_Gold", "pbrMetallicRoughness": {"baseColorFactor": [0.90, 0.74, 0.40, 1.0], "metallicFactor": 0.86, "roughnessFactor": 0.22}, "doubleSided": True},
        "JADE_GLOW": {"name": "Toon_Vision_JadeGlow", "pbrMetallicRoughness": {"baseColorFactor": [0.22, 0.88, 0.78, 1.0], "metallicFactor": 0.15, "roughnessFactor": 0.14}, "emissiveFactor": [0.16, 0.82, 0.72], "doubleSided": True},
        "TEAL_DARK": {"name": "Toon_Cloth_JadeDark", "pbrMetallicRoughness": {"baseColorFactor": [0.08, 0.29, 0.31, 1.0], "metallicFactor": 0.10, "roughnessFactor": 0.58}, "doubleSided": True},
        "TEAL_SILK": {"name": "Toon_Cloth_JadeSilk", "pbrMetallicRoughness": {"baseColorFactor": [0.16, 0.48, 0.47, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.52}, "doubleSided": True},
        "IVORY_SILK": {"name": "Toon_Cloth_IvorySilk", "pbrMetallicRoughness": {"baseColorFactor": [0.97, 0.96, 0.92, 1.0], "metallicFactor": 0.04, "roughnessFactor": 0.62}, "doubleSided": True},
        "RIBBON_CYAN": {"name": "Toon_Ribbon_CelestialSilk", "pbrMetallicRoughness": {"baseColorFactor": [0.50, 0.90, 0.85, 0.86], "metallicFactor": 0.10, "roughnessFactor": 0.36}, "alphaMode": "BLEND", "doubleSided": True},
    }
    custom_mat_ids = {}
    for k, mdef in custom_mats_def.items():
        materials.append(mdef)
        custom_mat_ids[k] = len(materials) - 1

    gltf_meshes = []
    gltf_nodes = []
    total_tris = 0

    for part_name in ["Head_Face", "Hair", "Body", "Outfit_Top", "Outfit_Bottom", "Shoes", "Accessories"]:
        prims = []
        part_tris = 0
        for item in buckets[part_name]:
            p_acc = add_acc(item["pos"].astype(np.float32), 5126, "VEC3", target=34962, with_minmax=True)
            n_acc = add_acc(item["nrm"].astype(np.float32), 5126, "VEC3", target=34962)
            u_acc = add_acc(item["uv"].astype(np.float32), 5126, "VEC2", target=34962)
            i_acc = add_acc(item["idx"].astype(np.uint32), 5125, "SCALAR", target=34963)
            mat_id = custom_mat_ids[item["custom_mat"]] if "custom_mat" in item else ensure_src_mat(item["src_mat"])
            prims.append({
                "attributes": {"POSITION": p_acc, "NORMAL": n_acc, "TEXCOORD_0": u_acc},
                "indices": i_acc,
                "material": mat_id,
            })
            part_tris += len(item["idx"]) // 3
        total_tris += part_tris
        gltf_meshes.append({"name": part_name, "primitives": prims})
        gltf_nodes.append({"name": part_name, "mesh": len(gltf_meshes) - 1})
        print(f"  Part {part_name:14s}: {part_tris:6d} tris ({len(prims)} primitives)")

    root_node_idx = len(gltf_nodes)
    gltf_nodes.append({
        "name": "OrientalLady_Qingxiao_170cm",
        "children": list(range(root_node_idx)),
    })

    gltf_doc = {
        "asset": {
            "version": "2.0",
            "generator": "ZPYG Oriental Anime NPR Exporter (Y-Up, +Z Forward, 170cm A-Pose)",
        },
        "scene": 0,
        "scenes": [{"name": "OrientalLady_Scene", "nodes": [root_node_idx]}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": materials,
        "textures": textures,
        "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": bin_offset}],
    }

    json_bytes = json.dumps(gltf_doc, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    bin_blob = b"".join(bin_chunks)
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    with open(OUT_GLB, "wb") as out:
        out.write(struct.pack("<III", 0x46546C67, 2, total_len))
        out.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        out.write(json_bytes)
        out.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        out.write(bin_blob)

    print(f"Exported {OUT_GLB} ({os.path.getsize(OUT_GLB)/1024/1024:.2f} MB) | Total tris = {total_tris}")


if __name__ == "__main__":
    main()
