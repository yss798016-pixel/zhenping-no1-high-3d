# -*- coding: utf-8 -*-
"""
镇平一高 3D 校园 · 东方风成女体「青霄仙子」Blender 三渲二 (Anime NPR / Cel-Shading) 工业级工程脚本
使用方法：
  1. 打开 Blender 3.6 / 4.x，切换至 Scripting 工作区，打开并运行本脚本；
  2. 脚本自动导入 models/oriental_lady_7parts.glb（170cm 标准 A-Pose、7 部件规范拆件），
     自动搭建：
       - Head_Face 球形法线传递修改器（DataTransfer + Smooth Proxy Sphere），彻底杜绝鼻侧/脸颊写实脏阴影
       - 日系三渲二 Toon Shader 节点网络（明快固有色 + 2 阶卡通硬/柔阴影 + 菲涅尔边缘高光 + 金属/漆皮/瞳孔独立材质分区）
       - 实时游戏级拓扑检查（输出总三角面数、非流形边检查与 7 部件清单）
       - 自动导出可直接用于 Unity / Unreal / Blender 的 .blend 与 .fbx 文件
"""
import os
import bpy
import bmesh

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
GLB_PATH = os.path.join(PROJECT_ROOT, "models", "oriental_lady_7parts.glb")
OUT_BLEND = os.path.join(PROJECT_ROOT, "models", "oriental_lady_npr.blend")
OUT_FBX = os.path.join(PROJECT_ROOT, "models", "oriental_lady_7parts.fbx")


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def build_cel_shader_material(mat, category="cloth"):
    """将标准 glTF 材质升级为《原神》风格 EEVEE 三渲二（Cel-Shading / NPR）节点网络"""
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links

    # 保留原始 BaseColor 贴图节点（若存在）
    base_tex_node = None
    orig_base_color = (0.95, 0.94, 0.90, 1.0)
    for n in list(nodes):
        if n.type == "TEX_IMAGE":
            base_tex_node = n
        elif n.type == "BSDF_PRINCIPLED":
            orig_base_color = tuple(n.inputs["Base Color"].default_value)

    for n in list(nodes):
        if n != base_tex_node:
            nodes.remove(n)

    out_node = nodes.new("ShaderNodeOutputMaterial")
    out_node.location = (760, 0)

    # 卡通主受光采集（Diffuse BSDF -> ShaderToRGB -> ColorRamp 阶梯阴影）
    diff = nodes.new("ShaderNodeBsdfDiffuse")
    diff.location = (-420, 120)
    s2rgb = nodes.new("ShaderNodeShaderToRGB")
    s2rgb.location = (-220, 120)
    links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-20, 120)
    if category == "skin":
        ramp.color_ramp.interpolation = "B_SPLINE"
        ramp.color_ramp.elements[0].position = 0.36
        ramp.color_ramp.elements[0].color = (0.86, 0.72, 0.68, 1.0)  # 干净通透的暖粉阴影，无脏灰
        ramp.color_ramp.elements[1].position = 0.48
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    elif category == "metal":
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.30
        ramp.color_ramp.elements[0].color = (0.48, 0.38, 0.18, 1.0)
        e_mid = ramp.color_ramp.elements.new(0.68)
        e_mid.color = (1.0, 0.92, 0.72, 1.0)
        ramp.color_ramp.elements[2].position = 0.88
        ramp.color_ramp.elements[2].color = (1.35, 1.25, 1.05, 1.0)  # 金属亮面高光带
    elif category == "eye":
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.94, 0.96, 1.0, 1.0)
        ramp.color_ramp.elements[1].position = 0.20
        ramp.color_ramp.elements[1].color = (1.05, 1.05, 1.05, 1.0)
    else:
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.42
        ramp.color_ramp.elements[0].color = (0.68, 0.76, 0.78, 1.0)  # 清透青灰卡通暗部
        ramp.color_ramp.elements[1].position = 0.48
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

    # 固有色 × 卡通色阶
    mix_mul = nodes.new("ShaderNodeMix")
    mix_mul.data_type = "RGBA"
    mix_mul.blend_type = "MULTIPLY"
    mix_mul.inputs["Factor"].default_value = 1.0
    mix_mul.location = (260, 120)
    if base_tex_node:
        base_tex_node.location = (-220, -140)
        links.new(base_tex_node.outputs["Color"], mix_mul.inputs["A"])
    else:
        mix_mul.inputs["A"].default_value = orig_base_color
    links.new(ramp.outputs["Color"], mix_mul.inputs["B"])

    # 菲涅尔二次元轮廓边缘光（Rim Light）
    lw = nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.22
    lw.location = (-20, -240)
    rim_ramp = nodes.new("ShaderNodeValToRGB")
    rim_ramp.location = (180, -240)
    rim_ramp.color_ramp.elements[0].position = 0.74
    rim_ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    rim_ramp.color_ramp.elements[1].position = 0.88
    rim_ramp.color_ramp.elements[1].color = (0.28, 0.36, 0.34, 1) if category != "metal" else (0.65, 0.56, 0.32, 1)
    links.new(lw.outputs["Facing"], rim_ramp.inputs["Fac"])

    mix_rim = nodes.new("ShaderNodeMix")
    mix_rim.data_type = "RGBA"
    mix_rim.blend_type = "ADD"
    mix_rim.inputs["Factor"].default_value = 0.65 if category != "eye" else 0.15
    mix_rim.location = (460, 80)
    links.new(mix_mul.outputs["Result"], mix_rim.inputs["A"])
    links.new(rim_ramp.outputs["Color"], mix_rim.inputs["B"])

    emis = nodes.new("ShaderNodeEmission")
    emis.location = (600, 80)
    emis.inputs["Strength"].default_value = 1.65 if category == "vision" else 1.0
    links.new(mix_rim.outputs["Result"], emis.inputs["Color"])
    links.new(emis.outputs["Emission"], out_node.inputs["Surface"])


def setup_spherical_face_normals(face_obj):
    """为 Head_Face 添加球形代理法线映射（DataTransfer），保证任意光角下面部柔和无脏影"""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.14, location=(0.0, 0.015, 1.54))
    proxy = bpy.context.active_object
    proxy.name = "Head_Face_SphericalNormalProxy"
    bpy.ops.object.shade_smooth()
    proxy.hide_viewport = True
    proxy.hide_render = True

    mod = face_obj.modifiers.new(name="AnimeSphericalNormals", type="DATA_TRANSFER")
    mod.object = proxy
    mod.use_loop_data = True
    mod.data_types_loops = {"CUSTOM_NORMAL"}
    mod.loop_mapping = "POLYINTERP_NEAREST"
    mod.mix_factor = 0.72
    return proxy


def setup_studio_lighting_and_camera():
    bpy.ops.object.light_add(type="SUN", location=(3.0, -3.5, 4.5))
    sun = bpy.context.active_object
    sun.name = "Anime_KeySun"
    sun.data.energy = 3.2
    sun.rotation_euler = (0.78, 0.12, 0.55)

    bpy.ops.object.camera_add(location=(0.0, -2.85, 0.96), rotation=(1.52, 0.0, 0.0))
    cam = bpy.context.active_object
    cam.name = "Anime_PreviewCam"
    bpy.context.scene.camera = cam


def main():
    if not os.path.exists(GLB_PATH):
        raise FileNotFoundError(f"未找到 GLB 文件：{GLB_PATH}，请先运行 export_oriental_lady_glb.py")

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=GLB_PATH)

    total_tris = 0
    face_obj = None
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.shade_smooth()
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        tris = len(bm.faces)
        non_manifold = sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
        total_tris += tris
        print(f"[Audit] {obj.name:16s} | tris={tris:6d} | non_manifold_edges={non_manifold}")

        if obj.name == "Head_Face":
            face_obj = obj

        for slot in obj.material_slots:
            m = slot.material
            if not m:
                continue
            mn = m.name.lower()
            if "vision" in mn or "jade" in mn and "glow" in mn:
                build_cel_shader_material(m, "vision")
            elif "gold" in mn or "metal" in mn:
                build_cel_shader_material(m, "metal")
            elif "eye" in mn:
                build_cel_shader_material(m, "eye")
            elif "skin" in mn or "face" in mn:
                build_cel_shader_material(m, "skin")
            else:
                build_cel_shader_material(m, "cloth")

    if face_obj:
        setup_spherical_face_normals(face_obj)

    setup_studio_lighting_and_camera()
    print(f"=== 东方风成女体「青霄仙子」Blender NPR 工程构建完成 | 总三角面数: {total_tris} ===")

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    bpy.ops.export_scene.fbx(filepath=OUT_FBX, use_selection=False, path_mode="COPY", embed_textures=True)
    print(f"已导出：{OUT_BLEND} 与 {OUT_FBX}")


if __name__ == "__main__":
    main()
