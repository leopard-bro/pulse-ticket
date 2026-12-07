"""
PulseTicket Museum Asset Pipeline: 6 High-Poly Sculpted Sanxingdui National Treasures (.glb)
===========================================================================================
Sculpts all 6 iconic Sanxingdui Museum relics in Blender 5.3 using Subsurf, tapered NURBS/Bezier
curves, lathe/spin profiles, mirror sculpting, and procedural relief displacement, then bakes true
Cycles RTX OptiX 1024x1024 PBR texture maps (AO-crevice Verdigris Patina BaseColor, Roughness, and
Tangent-Space Normal Map) directly into self-contained Draco + WebP `.glb` files:

  1. frontend/public/models/sanxingdui/sacred-tree.glb      (一号青铜神树)
  2. frontend/public/models/sanxingdui/standing-figure.glb  (青铜大立人像)
  3. frontend/public/models/sanxingdui/protruding-mask.glb  (青铜纵目面具)
  4. frontend/public/models/sanxingdui/gold-mask.glb        (黄金面具)
  5. frontend/public/models/sanxingdui/gold-scepter.glb     (古蜀金杖)
  6. frontend/public/models/sanxingdui/sun-wheel.glb        (青铜太阳轮)

Also saves an editable `.blend` showcase (`tools/blender/sanxingdui_relics.blend`) and a studio
Cycles contact-sheet render (`tools/blender/relics_showcase_preview.png`).
"""

import math
import os
import time
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "frontend", "public", "models", "sanxingdui")
os.makedirs(OUT_DIR, exist_ok=True)

BLEND_OUT = os.path.join(SCRIPT_DIR, "sanxingdui_relics.blend")
SHOWCASE_PREVIEW = os.path.join(SCRIPT_DIR, "relics_showcase_preview.png")

TEX_RES = 1024
BAKE_SAMPLES = 32


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_cycles_gpu():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = BAKE_SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = True

    prefs = bpy.context.preferences.addons["cycles"].preferences
    selected = "CPU"
    for backend in ("OPTIX", "CUDA", "HIP"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = "GPU"
                selected = f"{backend} ({gpus[0].name})"
                break
        except Exception:
            continue
    if selected == "CPU":
        scene.cycles.device = "CPU"
    print(f"[Cycles Relics] Backend: {selected}", flush=True)


def link_obj(col, obj):
    col.objects.link(obj)
    return obj


def shade_smooth_obj(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_subsurf(obj, levels=2):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def create_lathe_mesh(col, name, profile_rz, segments=40, cap_bottom=True, cap_top=True, location=(0, 0, 0), mat=None):
    """Creates a smooth revolved mesh from a list of (radius, z) points (bottom to top)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(col, obj)

    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segments):
            ang = (2.0 * math.pi * s) / segments
            v = bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z))
            ring.append(v)
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_bottom and profile_rz[0][0] > 1e-4:
        c = bm.verts.new((0, 0, profile_rz[0][1]))
        r0 = rings[0]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r0[sn], r0[s], c))

    if cap_top and profile_rz[-1][0] > 1e-4:
        c = bm.verts.new((0, 0, profile_rz[-1][1]))
        rt = rings[-1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((rt[s], rt[sn], c))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    shade_smooth_obj(obj)
    obj.location = location
    if mat:
        obj.data.materials.append(mat)
    return obj


def create_tube_curve(col, name, pts_with_radius, bevel_res=6, resolution_u=16, mat=None, cyclic=False):
    """Creates a smooth variable-radius 3D sculpted organic tube converted to clean mesh."""
    cdata = bpy.data.curves.new(name=name + "_Curve", type="CURVE")
    cdata.dimensions = "3D"
    cdata.resolution_u = resolution_u
    cdata.bevel_depth = 1.0
    cdata.bevel_resolution = bevel_res
    cdata.use_fill_caps = True

    spline = cdata.splines.new("NURBS")
    spline.points.add(len(pts_with_radius) - 1)
    for i, (x, y, z, rad) in enumerate(pts_with_radius):
        spline.points[i].co = (x, y, z, 1.0)
        spline.points[i].radius = rad
    spline.use_endpoint_u = not cyclic
    spline.use_cyclic_u = cyclic
    spline.order_u = min(4, len(pts_with_radius))

    cobj = bpy.data.objects.new(name, cdata)
    link_obj(col, cobj)
    if mat:
        cobj.data.materials.append(mat)

    bpy.ops.object.select_all(action="DESELECT")
    cobj.select_set(True)
    bpy.context.view_layer.objects.active = cobj
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.view_layer.objects.active
    shade_smooth_obj(mesh_obj)
    return mesh_obj


def create_beveled_box(col, name, size_xyz, location=(0, 0, 0), rot_deg=(0, 0, 0), bevel=0.02, segs=2, mat=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(col, obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    if bevel > 0:
        bw = min(bevel, min(size_xyz) * 0.28)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bw, segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    shade_smooth_obj(obj)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if mat:
        obj.data.materials.append(mat)
    return obj


def create_uv_sphere(col, name, radius, scale_xyz=(1, 1, 1), location=(0, 0, 0), rot_deg=(0, 0, 0), segs=28, rings=18, mat=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(col, obj)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale_xyz, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    shade_smooth_obj(obj)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if mat:
        obj.data.materials.append(mat)
    return obj


# ======================================================================================
# PROCEDURAL MUSEUM MATERIALS (Cycles AO-Crevice Patina + Edge Wear + Hammered Relief)
# ======================================================================================

def make_ancient_bronze_shader(name="Mat_ShuBronze", patina_bias=0.55):
    """Rich procedural Cycles shader: oxidized turquoise verdigris settles inside AO crevices,
    while exposed ridges gleam with warm antique rubbed bronze and pitted corrosion micro-bump."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.80

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    # Fine corrosion pitting noise + broader mineral mottling noise
    noise_broad = nt.nodes.new("ShaderNodeTexNoise")
    noise_broad.inputs["Scale"].default_value = 4.2
    noise_broad.inputs["Detail"].default_value = 8.0
    noise_broad.inputs["Roughness"].default_value = 0.65

    noise_fine = nt.nodes.new("ShaderNodeTexNoise")
    noise_fine.inputs["Scale"].default_value = 26.0
    noise_fine.inputs["Detail"].default_value = 10.0
    noise_fine.inputs["Roughness"].default_value = 0.72

    voronoi = nt.nodes.new("ShaderNodeTexVoronoi")
    voronoi.inputs["Scale"].default_value = 18.0

    # True Cycles Ambient Occlusion node -> drives turquoise patina accumulation inside carved recesses!
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.42

    # Combine AO + broad noise into patina mask (0 = rubbed warm bronze edge, 1 = deep verdigris patina)
    mix_mask = nt.nodes.new("ShaderNodeMix")
    mix_mask.data_type = "FLOAT"
    mix_mask.inputs["Factor"].default_value = 0.45

    inv_ao = nt.nodes.new("ShaderNodeMath")
    inv_ao.operation = "SUBTRACT"
    inv_ao.inputs[0].default_value = 1.0

    ramp_patina = nt.nodes.new("ShaderNodeValToRGB")
    ramp_patina.color_ramp.elements[0].position = max(0.08, 0.48 - patina_bias * 0.3)
    ramp_patina.color_ramp.elements[0].color = (0.36, 0.27, 0.14, 1.0)  # Rubbed warm antique bronze
    e1 = ramp_patina.color_ramp.elements.new(0.55)
    e1.color = (0.14, 0.34, 0.29, 1.0)  # Deep Shu bronze jade-green
    ramp_patina.color_ramp.elements[1].position = 0.86
    ramp_patina.color_ramp.elements[1].color = (0.28, 0.56, 0.47, 1.0)  # Oxidized turquoise verdigris crust

    # Multiply subtle dark crevice AO occlusion onto final base color for rich visual depth
    ao_dark_ramp = nt.nodes.new("ShaderNodeValToRGB")
    ao_dark_ramp.color_ramp.elements[0].position = 0.05
    ao_dark_ramp.color_ramp.elements[0].color = (0.18, 0.22, 0.20, 1.0)
    ao_dark_ramp.color_ramp.elements[1].position = 0.85
    ao_dark_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    mul_col = nt.nodes.new("ShaderNodeMix")
    mul_col.data_type = "RGBA"
    mul_col.blend_type = "MULTIPLY"
    mul_col.inputs["Factor"].default_value = 0.85

    # Roughness: rubbed edges glossy (0.26), oxidized verdigris matte (0.76)
    ramp_rough = nt.nodes.new("ShaderNodeValToRGB")
    ramp_rough.color_ramp.elements[0].position = 0.15
    ramp_rough.color_ramp.elements[0].color = (0.24, 0.24, 0.24, 1.0)
    ramp_rough.color_ramp.elements[1].position = 0.82
    ramp_rough.color_ramp.elements[1].color = (0.78, 0.78, 0.78, 1.0)

    # Micro-pitted cast bronze bump -> baked cleanly to tangent-space Normal Map!
    bump_mix = nt.nodes.new("ShaderNodeMath")
    bump_mix.operation = "ADD"
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.32
    bump.inputs["Distance"].default_value = 0.012

    nt.links.new(tex_coord.outputs["Object"], noise_broad.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise_fine.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], voronoi.inputs["Vector"])

    nt.links.new(ao.outputs["AO"], inv_ao.inputs[1])
    nt.links.new(inv_ao.outputs["Value"], mix_mask.inputs["A"])
    nt.links.new(noise_broad.outputs["Fac"], mix_mask.inputs["B"])

    nt.links.new(mix_mask.outputs["Result"], ramp_patina.inputs["Fac"])
    nt.links.new(ao.outputs["AO"], ao_dark_ramp.inputs["Fac"])
    nt.links.new(ramp_patina.outputs["Color"], mul_col.inputs["A"])
    nt.links.new(ao_dark_ramp.outputs["Color"], mul_col.inputs["B"])
    nt.links.new(mul_col.outputs["Result"], bsdf.inputs["Base Color"])

    nt.links.new(mix_mask.outputs["Result"], ramp_rough.inputs["Fac"])
    nt.links.new(ramp_rough.outputs["Color"], bsdf.inputs["Roughness"])

    nt.links.new(noise_fine.outputs["Fac"], bump_mix.inputs[0])
    nt.links.new(voronoi.outputs["Distance"], bump_mix.inputs[1])
    nt.links.new(bump_mix.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_hammered_gold_shader(name="Mat_ShuGold"):
    """Authentic ancient Shu hammered 24K gold foil with hand-hammered Voronoi dimples and subtle soil-tarnish AO."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.94

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.28

    voronoi = nt.nodes.new("ShaderNodeTexVoronoi")
    voronoi.feature = "SMOOTH_F1"
    voronoi.inputs["Scale"].default_value = 22.0

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 8.0
    noise.inputs["Detail"].default_value = 7.0

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    ramp_col.color_ramp.elements[0].position = 0.12
    ramp_col.color_ramp.elements[0].color = (0.52, 0.34, 0.08, 1.0)  # Aged bronze-gold in creases
    ramp_col.color_ramp.elements[1].position = 0.80
    ramp_col.color_ramp.elements[1].color = (0.96, 0.76, 0.26, 1.0)  # Radiant 24K hammered gold

    ramp_rough = nt.nodes.new("ShaderNodeValToRGB")
    ramp_rough.color_ramp.elements[0].position = 0.2
    ramp_rough.color_ramp.elements[0].color = (0.16, 0.16, 0.16, 1.0)
    ramp_rough.color_ramp.elements[1].position = 0.85
    ramp_rough.color_ramp.elements[1].color = (0.38, 0.38, 0.38, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.008

    nt.links.new(tex_coord.outputs["Object"], voronoi.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(ao.outputs["AO"], ramp_col.inputs["Fac"])
    nt.links.new(ramp_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], ramp_rough.inputs["Fac"])
    nt.links.new(ramp_rough.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(voronoi.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_museum_mount_shader(name="Mat_MuseumMount"):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.08, 0.09, 0.11, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.75
        bsdf.inputs["Roughness"].default_value = 0.34
    return mat


# ======================================================================================
# RELIC 1: 一号青铜神树 (Sacred Bronze Tree)
# ======================================================================================

def build_sacred_tree(mat_bronze, mat_gold, mat_dark):
    col = bpy.data.collections.new("Relic_SacredTree")
    bpy.context.scene.collection.children.link(col)

    # 1. Sculpted Three-Tiered Sacred Mountain Base (三层座神山底座)
    mountain_profile = [
        (1.65, 0.00), (1.58, 0.14), (1.42, 0.30), (1.30, 0.42),
        (1.36, 0.48), (1.12, 0.68), (0.94, 0.88), (0.98, 0.94),
        (0.72, 1.18), (0.48, 1.42), (0.34, 1.56),
    ]
    create_lathe_mesh(col, "TreeMountainBase", mountain_profile, segments=28, mat=mat_bronze)

    # Three organic sweeping mountain buttress ribs + ring bases around tripod legs
    for i in range(3):
        ang = (i * 2.0 * math.pi) / 3.0
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (ca * 1.72, sa * 1.72, 0.05, 0.28),
            (ca * 1.42, sa * 1.42, 0.52, 0.24),
            (ca * 0.95, sa * 0.95, 1.05, 0.20),
            (ca * 0.38, sa * 0.38, 1.48, 0.16),
        ]
        create_tube_curve(col, f"MountainRib_{i}", pts, bevel_res=4, resolution_u=10, mat=mat_bronze)
        a2 = ang + math.pi / 3.0
        create_uv_sphere(col, f"MountainPeak_{i}", 0.24, (1.1, 1.1, 1.6), (math.cos(a2) * 1.12, math.sin(a2) * 1.12, 0.62), segs=18, rings=12, mat=mat_bronze)

    # 2. Tapered Fluted Bronze Trunk (通高 5.8m normalized scale -> auto-scaled to 11.8m in Three.js)
    trunk_profile = [
        (0.32, 1.38), (0.28, 1.60), (0.25, 2.30), (0.31, 2.38), (0.24, 2.46),
        (0.22, 3.65), (0.28, 3.73), (0.20, 3.81),
        (0.18, 4.95), (0.24, 5.03), (0.16, 5.11),
        (0.14, 5.65), (0.19, 5.75), (0.10, 5.90),
    ]
    create_lathe_mesh(col, "TreeTrunk", trunk_profile, segments=22, mat=mat_bronze)

    # Ornate gilded collar rings at the 3 branch tiers
    for idx, tz in enumerate((2.38, 3.73, 5.03)):
        r = 0.32 - idx * 0.035
        create_lathe_mesh(
            col,
            f"TrunkCollar_{idx}",
            [(r, tz - 0.08), (r + 0.07, tz - 0.03), (r + 0.07, tz + 0.03), (r, tz + 0.08)],
            segments=22,
            mat=mat_gold,
        )

    # 3. Three Tiers x 3 Graceful S-Curved Branches + Secondary Fruit Twigs + 9 Sculpted Solar Birds
    tier_cfg = [(2.38, 2.25, 0.0), (3.73, 1.92, math.pi / 3.0), (5.03, 1.52, 2.0 * math.pi / 3.0)]
    for t_idx, (tz, rad, ang_off) in enumerate(tier_cfg):
        for b in range(3):
            ang = ang_off + (b * 2.0 * math.pi) / 3.0
            ca, sa = math.cos(ang), math.sin(ang)
            r0 = 0.095 - t_idx * 0.012
            b_pts = [
                (ca * 0.22, sa * 0.22, tz, r0 * 1.15),
                (ca * (rad * 0.40), sa * (rad * 0.40), tz + 0.56, r0 * 0.92),
                (ca * (rad * 0.78), sa * (rad * 0.78), tz - 0.08, r0 * 0.74),
                (ca * rad, sa * rad, tz + 0.24, r0 * 0.55),
            ]
            create_tube_curve(col, f"Branch_{t_idx}_{b}", b_pts, bevel_res=3, resolution_u=10, mat=mat_bronze)

            f_pts = [
                (ca * (rad * 0.58), sa * (rad * 0.58), tz + 0.18, r0 * 0.55),
                (ca * (rad * 0.68), sa * (rad * 0.68), tz - 0.22, r0 * 0.42),
                (ca * (rad * 0.74), sa * (rad * 0.74), tz - 0.42, r0 * 0.28),
            ]
            create_tube_curve(col, f"Twig_{t_idx}_{b}", f_pts, bevel_res=3, resolution_u=8, mat=mat_bronze)
            create_lathe_mesh(
                col,
                f"Fruit_{t_idx}_{b}",
                [(0.02, tz - 0.62), (0.12, tz - 0.52), (0.13, tz - 0.42), (0.06, tz - 0.36)],
                segments=12,
                location=(ca * (rad * 0.74), sa * (rad * 0.74), 0),
                mat=mat_gold,
            )

            tip_x, tip_y, tip_z = ca * rad, sa * rad, tz + 0.24
            create_lathe_mesh(
                col,
                f"LotusPerch_{t_idx}_{b}",
                [(0.05, tip_z - 0.04), (0.18, tip_z + 0.05), (0.22, tip_z + 0.11), (0.10, tip_z + 0.08)],
                segments=12,
                location=(tip_x, tip_y, 0),
                mat=mat_bronze,
            )

            bird_z = tip_z + 0.20
            yaw = math.degrees(ang) + 90.0
            create_uv_sphere(col, f"BirdBody_{t_idx}_{b}", 0.14, (0.72, 1.45, 0.78), (tip_x, tip_y, bird_z), (16, 0, yaw), 12, 10, mat_gold)
            fwd_x, fwd_y = -math.sin(ang), math.cos(ang)
            neck_pts = [
                (tip_x + fwd_x * 0.10, tip_y + fwd_y * 0.10, bird_z + 0.04, 0.052),
                (tip_x + fwd_x * 0.16, tip_y + fwd_y * 0.16, bird_z + 0.20, 0.045),
                (tip_x + fwd_x * 0.24, tip_y + fwd_y * 0.24, bird_z + 0.26, 0.055),
                (tip_x + fwd_x * 0.36, tip_y + fwd_y * 0.36, bird_z + 0.24, 0.014),
            ]
            create_tube_curve(col, f"BirdNeckBeak_{t_idx}_{b}", neck_pts, bevel_res=3, resolution_u=8, mat=mat_gold)
            tail_pts = [
                (tip_x - fwd_x * 0.14, tip_y - fwd_y * 0.14, bird_z - 0.02, 0.045),
                (tip_x - fwd_x * 0.34, tip_y - fwd_y * 0.34, bird_z + 0.08, 0.065),
                (tip_x - fwd_x * 0.48, tip_y - fwd_y * 0.48, bird_z + 0.16, 0.02),
            ]
            create_tube_curve(col, f"BirdTail_{t_idx}_{b}", tail_pts, bevel_res=3, resolution_u=8, mat=mat_gold)
            for wside in (-1, 1):
                wx = tip_x + ca * wside * 0.22
                wy = tip_y + sa * wside * 0.22
                create_beveled_box(
                    col,
                    f"BirdWing_{t_idx}_{b}_{wside}",
                    (0.38, 0.16, 0.032),
                    (wx, wy, bird_z + 0.08),
                    (wside * 24, -12, math.degrees(ang)),
                    bevel=0.010,
                    segs=1,
                    mat=mat_gold,
                )

    # 4. Coiled Descending Bronze Dragon spiraling gracefully down the trunk (盘龙)
    dragon_pts = []
    for i in range(28):
        t = i / 27.0
        theta = t * math.pi * 4.5
        r = 0.36 + (1.0 - t) * 0.18 + math.sin(t * math.pi) * 0.12
        z = 5.45 - t * 4.05
        rad = 0.045 + math.sin(t * math.pi * 0.85) * 0.085
        dragon_pts.append((math.cos(theta) * r, math.sin(theta) * r, z, rad))
    create_tube_curve(col, "CoiledDragonBody", dragon_pts, bevel_res=4, resolution_u=14, mat=mat_bronze)

    # Sculpted Dragon Head + twin curved horns at lower coil end
    hx, hy, hz, _ = dragon_pts[-1]
    create_uv_sphere(col, "DragonHead", 0.20, (0.95, 1.45, 0.85), (hx, hy, hz - 0.08), (-35, 0, 120), 18, 12, mat_gold)
    for hside in (-1, 1):
        horn_pts = [
            (hx + hside * 0.08, hy, hz + 0.05, 0.032),
            (hx + hside * 0.18, hy + 0.12, hz + 0.24, 0.022),
            (hx + hside * 0.24, hy + 0.22, hz + 0.38, 0.008),
        ]
        create_tube_curve(col, f"DragonHorn_{hside}", horn_pts, bevel_res=4, mat=mat_gold)

    # Crown sun-wheel finial at very top of trunk
    create_lathe_mesh(
        col,
        "TreeCrownFinial",
        [(0.08, 5.88), (0.24, 6.08), (0.14, 6.26), (0.02, 6.45)],
        segments=24,
        mat=mat_gold,
    )

    return col


# ======================================================================================
# RELIC 2: 青铜纵目面具 (Giant Protruding-Eye Bronze Mask)
# ======================================================================================

def build_protruding_mask(mat_bronze, mat_gold, mat_mount):
    col = bpy.data.collections.new("Relic_ProtrudingMask")
    bpy.context.scene.collection.children.link(col)

    # 1. Sculpted Concave Contoured Bronze Face Shell (curved U-profile, NOT a flat box!)
    mesh = bpy.data.meshes.new("MaskFaceShell")
    obj = bpy.data.objects.new("MaskFaceShell", mesh)
    link_obj(col, obj)
    bm = bmesh.new()

    nx, nz = 18, 12
    grid = []
    for iz in range(nz + 1):
        v = iz / nz  # 0 = chin, 1 = forehead
        row = []
        for ix in range(nx + 1):
            u = (ix / nx) * 2.0 - 1.0  # -1..+1 left to right
            # Authentic Shu mask contour: wider at cheekbones/brow, subtly tapered at jaw
            half_w = 1.08 + 0.14 * math.sin(v * math.pi * 0.85) - 0.16 * (1.0 - v) ** 2
            x = u * half_w
            z = 1.05 + v * 1.48
            # Deep curved concave U-wrap toward back (+Y is back, -Y is front facing viewer!)
            y = 0.42 * (u ** 2) - 0.08 * math.sin(v * math.pi)
            # Subtle cheekbone & brow swell
            brow = 0.09 * math.exp(-((v - 0.74) / 0.10) ** 2) * (1.0 - 0.3 * abs(u))
            cheek = 0.07 * math.exp(-((v - 0.42) / 0.16) ** 2) * math.exp(-((abs(u) - 0.48) / 0.28) ** 2)
            jaw_lip = 0.05 * math.exp(-((v - 0.18) / 0.07) ** 2) * max(0.0, 1.0 - abs(u) * 1.1)
            y -= (brow + cheek + jaw_lip)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.12
    solid.offset = 0.5
    add_subsurf(obj, 1)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    shade_smooth_obj(obj)
    obj.data.materials.append(mat_bronze)

    # 2. Sharp Sweeping Sword-Like Eyebrows (剑眉), Almond Eye Sockets & Iconic Cylindrical Protruding Eyes!
    for side in (-1, 1):
        # Sweeping arched eyebrow ridge
        brow_pts = [
            (side * 0.12, -0.14, 2.08, 0.065),
            (side * 0.46, -0.11, 2.22, 0.078),
            (side * 0.88, 0.08, 2.18, 0.062),
            (side * 1.12, 0.34, 2.08, 0.030),
        ]
        create_tube_curve(col, f"MaskBrow_{side}", brow_pts, bevel_res=5, mat=mat_bronze)

        # Almond-shaped raised eyelids framing the protruding eye cylinder
        for lid_dir in (-1, 1):
            lid_pts = [
                (side * 0.24, -0.06, 1.88, 0.032),
                (side * 0.58, -0.08, 1.88 + lid_dir * 0.16, 0.042),
                (side * 0.94, 0.14, 1.92, 0.028),
            ]
            create_tube_curve(col, f"MaskLid_{side}_{lid_dir}", lid_pts, bevel_res=4, mat=mat_bronze)

        # Iconic Twin Cylindrical Protruding Pupils (16cm 柱状纵目, projecting forward along -Y!)
        eye_x = side * 0.54
        eye_z = 1.88
        eye_prof = [
            (0.18, 0.0), (0.15, 0.15), (0.14, 0.72), (0.16, 0.82),
            (0.15, 0.88), (0.11, 0.89), (0.04, 0.86),
        ]
        eye_obj = create_lathe_mesh(col, f"ProtrudingEye_{side}", eye_prof, segments=32, mat=mat_bronze)
        eye_obj.location = (eye_x, -0.05, eye_z)
        eye_obj.rotation_euler = (math.radians(90), 0, math.radians(-side * 5.0))

        # Gilded concentric pupil rim accent
        ring_prof = [(0.135, 0.86), (0.158, 0.87), (0.158, 0.90), (0.125, 0.90)]
        ring_obj = create_lathe_mesh(col, f"EyeIrisRing_{side}", ring_prof, segments=28, mat=mat_gold)
        ring_obj.location = (eye_x, -0.05, eye_z)
        ring_obj.rotation_euler = (math.radians(90), 0, math.radians(-side * 5.0))

        # 3. Massive Sweeping Peach-Shaped Winged Ears (招风大耳!)
        emesh = bpy.data.meshes.new(f"MaskEar_{side}")
        eobj = bpy.data.objects.new(f"MaskEar_{side}", emesh)
        link_obj(col, eobj)
        ebm = bmesh.new()
        # Curved sculptural ear silhouette in XZ plane with Y sweep
        ear_outline = [
            (side * 1.05, 0.36, 1.50),
            (side * 1.52, 0.44, 1.44),
            (side * 2.02, 0.56, 1.78),
            (side * 2.38, 0.68, 2.38),  # Sweeping upward pointed tip!
            (side * 1.84, 0.52, 2.34),
            (side * 1.38, 0.42, 2.22),
            (side * 1.06, 0.38, 2.18),
        ]
        v_ring = [ebm.verts.new(p) for p in ear_outline]
        ebm.faces.new(v_ring)
        ebm.to_mesh(emesh)
        ebm.free()
        esolid = eobj.modifiers.new("Solidify", "SOLIDIFY")
        esolid.thickness = 0.08
        ebevel = eobj.modifiers.new("Bevel", "BEVEL")
        ebevel.width = 0.025
        ebevel.segments = 2
        add_subsurf(eobj, 1)
        bpy.ops.object.select_all(action="DESELECT")
        eobj.select_set(True)
        bpy.context.view_layer.objects.active = eobj
        bpy.ops.object.convert(target="MESH")
        eobj = bpy.context.view_layer.objects.active
        shade_smooth_obj(eobj)
        eobj.data.materials.append(mat_bronze)

        # Raised sculpted ear rim scroll ridge
        ear_rib = [
            (side * 1.10, 0.34, 1.52, 0.048),
            (side * 1.62, 0.42, 1.52, 0.052),
            (side * 2.28, 0.62, 2.32, 0.036),
            (side * 1.45, 0.38, 2.18, 0.044),
        ]
        create_tube_curve(col, f"MaskEarRib_{side}", ear_rib, bevel_res=5, mat=mat_bronze)

    # 4. Sculpted Hooked Aquiline Nose (高挺钩鼻) + Flared Nostrils
    nose_pts = [
        (0.0, -0.10, 2.14, 0.095),
        (0.0, -0.26, 1.84, 0.135),
        (0.0, -0.34, 1.64, 0.165),
        (0.0, -0.22, 1.54, 0.115),
    ]
    create_tube_curve(col, "MaskNoseBridge", nose_pts, bevel_res=6, mat=mat_bronze)
    for side in (-1, 1):
        create_uv_sphere(col, f"NoseWing_{side}", 0.14, (1.2, 0.9, 0.8), (side * 0.17, -0.22, 1.60), mat=mat_bronze)

    # 5. Wide Upturned Mysterious Smile Lips (宽阔嘴缝)
    for lip_z, r_lip in ((1.34, 0.052), (1.24, 0.048)):
        lip_pts = [
            (-0.78, 0.14, lip_z + 0.08, r_lip * 0.6),
            (-0.40, -0.09, lip_z, r_lip),
            (0.0, -0.14, lip_z - 0.01, r_lip * 1.05),
            (0.40, -0.09, lip_z, r_lip),
            (0.78, 0.14, lip_z + 0.08, r_lip * 0.6),
        ]
        create_tube_curve(col, f"MaskLip_{lip_z:.2f}", lip_pts, bevel_res=5, mat=mat_bronze)

    # 6. Towering Scrolled Kuilong Forehead Crest (额中夔龙额饰!)
    crest_pts = [
        (0.0, -0.06, 2.26, 0.11),
        (0.0, -0.34, 2.66, 0.12),
        (0.0, -0.52, 3.16, 0.11),
        (0.0, -0.22, 3.68, 0.095),
        (0.0, 0.24, 3.74, 0.08),
        (0.0, 0.34, 3.36, 0.06),
        (0.0, 0.08, 3.16, 0.045),
    ]
    create_tube_curve(col, "KuilongCrestMain", crest_pts, bevel_res=6, resolution_u=22, mat=mat_bronze)
    # Ornate gilded flanking cloud-volutes on Kuilong crest
    for side in (-1, 1):
        vol_pts = [
            (side * 0.06, -0.26, 2.68, 0.045),
            (side * 0.26, -0.36, 2.98, 0.055),
            (side * 0.34, -0.16, 3.32, 0.042),
            (side * 0.18, 0.06, 3.40, 0.025),
        ]
        create_tube_curve(col, f"KuilongScroll_{side}", vol_pts, bevel_res=4, mat=mat_gold)

    # 7. Sleek Museum Dark-Steel Display Support Stanchion
    create_beveled_box(col, "MountBasePlate", (1.2, 0.85, 0.08), (0, 0.22, 0.04), bevel=0.02, mat=mat_mount)
    create_tube_curve(col, "MountPost", [(0, 0.28, 0.06, 0.075), (0, 0.28, 1.32, 0.065), (0, 0.16, 1.65, 0.05)], bevel_res=5, mat=mat_mount)

    return col


# ======================================================================================
# RELIC 3: 青铜大立人像 (Great Bronze Standing Figure)
# ======================================================================================

def build_standing_figure(mat_bronze, mat_gold, mat_mount):
    col = bpy.data.collections.new("Relic_StandingFigure")
    bpy.context.scene.collection.children.link(col)

    # 1. Iconic Multi-Tiered Beast-Face Square Altar Pedestal (兽面纹四足方座)
    create_beveled_box(col, "PedBasePlinth", (1.42, 1.42, 0.16), (0, 0, 0.08), bevel=0.03, mat=mat_bronze)
    # Four sculpted inward-curved corner elephant/taotie altar legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg_pts = [
                (sx * 0.56, sy * 0.56, 0.14, 0.14),
                (sx * 0.62, sy * 0.62, 0.42, 0.16),
                (sx * 0.48, sy * 0.48, 0.78, 0.14),
            ]
            create_tube_curve(col, f"AltarLeg_{sx}_{sy}", leg_pts, bevel_res=5, mat=mat_bronze)
    # Central beast-face altar block + gilded relief band + stepped lotus waist
    create_beveled_box(col, "AltarCore", (0.98, 0.98, 0.64), (0, 0, 0.48), bevel=0.04, mat=mat_bronze)
    create_beveled_box(col, "AltarCap", (1.28, 1.28, 0.14), (0, 0, 0.86), bevel=0.03, mat=mat_bronze)
    create_beveled_box(col, "AltarGoldTrim", (1.10, 1.10, 0.08), (0, 0, 0.96), bevel=0.015, mat=mat_gold)
    create_beveled_box(col, "AltarUpperStage", (0.92, 0.92, 0.18), (0, 0, 1.09), bevel=0.03, mat=mat_bronze)

    # 2. Barefoot Anklet Feet standing squarely on top of the altar (y = 1.18..1.52)
    for side in (-1, 1):
        fx = side * 0.21
        create_beveled_box(col, f"Foot_{side}", (0.18, 0.46, 0.11), (fx, -0.05, 1.23), bevel=0.035, mat=mat_bronze)
        # Anklet ring (脚镯)
        create_lathe_mesh(
            col,
            f"Anklet_{side}",
            [(0.095, 1.28), (0.125, 1.32), (0.125, 1.37), (0.095, 1.40)],
            segments=20,
            location=(fx, 0.04, 0),
            mat=mat_gold,
        )
        create_lathe_mesh(
            col,
            f"Calf_{side}",
            [(0.09, 1.32), (0.11, 1.72), (0.13, 1.98)],
            segments=20,
            location=(fx, 0.04, 0),
            mat=mat_bronze,
        )

    # 3. Slender Sculpted Ceremonial Three-Layer Robe with Flared Swallow-Tail Hem (燕尾礼服)
    robe_profile = [
        (0.42, 1.88), (0.36, 2.15), (0.31, 2.55), (0.28, 2.95),
        (0.32, 3.10), (0.29, 3.22),  # Waist sash swell
        (0.35, 3.55), (0.43, 3.88), (0.46, 4.02), (0.22, 4.12),
    ]
    robe = create_lathe_mesh(col, "CeremonialRobe", robe_profile, segments=32, mat=mat_bronze)
    robe.scale = (1.12, 0.78, 1.0)
    bpy.ops.object.select_all(action="DESELECT")
    robe.select_set(True)
    bpy.context.view_layer.objects.active = robe
    bpy.ops.object.transform_apply(scale=True)

    # Iconic Swallow-Tail Rear Coat Hem (燕尾后摆) draping behind legs
    for side in (-1, 1):
        tail_pts = [
            (side * 0.16, 0.24, 2.25, 0.12),
            (side * 0.22, 0.34, 1.82, 0.10),
            (side * 0.26, 0.42, 1.48, 0.06),
        ]
        create_tube_curve(col, f"SwallowTail_{side}", tail_pts, bevel_res=5, mat=mat_bronze)

    # Diagonal Right-Over-Left Ceremonial Lapel & Gold Waist Sash (右衽龙纹金带)
    lapel_pts = [
        (-0.22, -0.24, 4.04, 0.042),
        (0.06, -0.32, 3.68, 0.046),
        (0.26, -0.25, 3.24, 0.044),
        (0.28, -0.24, 2.10, 0.040),
    ]
    create_tube_curve(col, "RobeGoldLapel", lapel_pts, bevel_res=4, mat=mat_gold)
    create_lathe_mesh(
        col,
        "WaistSash",
        [(0.34, 3.04), (0.37, 3.10), (0.37, 3.18), (0.34, 3.24)],
        segments=28,
        mat=mat_gold,
    )

    # 4. Broad Square Shoulders, Raised Muscular Arms & Oversized Ceremonial Ring Hands (夸张环握双手!)
    create_beveled_box(col, "ShoulderYoke", (1.06, 0.44, 0.28), (0, 0, 3.96), bevel=0.07, mat=mat_bronze)

    # Left arm (lower ring hand)
    l_arm_pts = [
        (-0.48, 0.02, 3.92, 0.135),
        (-0.62, -0.06, 3.48, 0.120),
        (-0.44, -0.36, 3.44, 0.115),
        (-0.14, -0.58, 3.52, 0.125),
    ]
    create_tube_curve(col, "LeftArm", l_arm_pts, bevel_res=6, mat=mat_bronze)
    # Left oversized curled hollow ring hand (front-left)
    l_hand = create_lathe_mesh(
        col,
        "LeftRingHand",
        [(0.11, -0.11), (0.21, -0.10), (0.21, 0.10), (0.11, 0.11)],
        segments=24,
        mat=mat_bronze,
    )
    l_hand.location = (-0.06, -0.68, 3.54)
    l_hand.rotation_euler = (math.radians(82), math.radians(12), math.radians(24))

    # Right arm (higher ring hand raised toward chest!)
    r_arm_pts = [
        (0.48, 0.02, 3.92, 0.135),
        (0.64, -0.06, 3.58, 0.120),
        (0.46, -0.34, 3.74, 0.115),
        (0.16, -0.56, 3.94, 0.125),
    ]
    create_tube_curve(col, "RightArm", r_arm_pts, bevel_res=6, mat=mat_bronze)
    r_hand = create_lathe_mesh(
        col,
        "RightRingHand",
        [(0.11, -0.11), (0.22, -0.10), (0.22, 0.10), (0.11, 0.11)],
        segments=24,
        mat=mat_bronze,
    )
    r_hand.location = (0.06, -0.66, 3.96)
    r_hand.rotation_euler = (math.radians(78), math.radians(-14), math.radians(-22))

    # Gilded ceremonial armlets on both forearms
    create_uv_sphere(col, "ArmletL", 0.145, (1.0, 1.0, 0.65), (-0.42, -0.34, 3.45), (0, 60, 0), 18, 10, mat_gold)
    create_uv_sphere(col, "ArmletR", 0.145, (1.0, 1.0, 0.65), (0.44, -0.32, 3.72), (0, -60, 0), 18, 10, mat_gold)

    # 5. Sculpted Angular Ancient Shu Head + Ears + Towering Multi-Tiered Sun Crown (高冠!)
    create_lathe_mesh(col, "Neck", [(0.17, 4.06), (0.15, 4.30)], segments=20, mat=mat_bronze)
    # Sculpted elongated Shu bronze head
    head = create_uv_sphere(col, "StandingHead", 0.30, (0.86, 0.94, 1.24), (0, -0.02, 4.60), mat=mat_bronze)
    # Prominent brow, hooked nose & wide solemn mouth
    create_beveled_box(col, "HeadBrow", (0.46, 0.14, 0.08), (0, -0.25, 4.72), bevel=0.025, mat=mat_bronze)
    create_beveled_box(col, "HeadNose", (0.10, 0.16, 0.22), (0, -0.29, 4.58), (12, 0, 0), bevel=0.025, mat=mat_bronze)
    create_beveled_box(col, "HeadMouth", (0.26, 0.10, 0.05), (0, -0.26, 4.39), bevel=0.015, mat=mat_bronze)
    for side in (-1, 1):
        create_beveled_box(col, f"HeadEar_{side}", (0.08, 0.18, 0.32), (side * 0.28, 0.0, 4.60), (0, side * 12, 0), bevel=0.02, mat=mat_bronze)

    # Towering Ornate Floral Sun Crown (花状高冠)
    crown_prof = [
        (0.28, 4.86), (0.34, 4.96), (0.32, 5.14), (0.40, 5.26),
        (0.36, 5.44), (0.46, 5.66), (0.42, 5.82), (0.32, 5.85),
    ]
    create_lathe_mesh(col, "SunCrownBody", crown_prof, segments=24, mat=mat_gold)
    # Vertical ceremonial sun-plume ribs around crown
    for k in range(8):
        ang = (k * 2.0 * math.pi) / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        plume_pts = [
            (ca * 0.32, sa * 0.32, 4.96, 0.036),
            (ca * 0.44, sa * 0.44, 5.44, 0.040),
            (ca * 0.48, sa * 0.48, 5.92, 0.022),
        ]
        create_tube_curve(col, f"CrownPlume_{k}", plume_pts, bevel_res=4, mat=mat_bronze)

    return col


# ======================================================================================
# RELIC 4: 黄金面具 (Hammered 24K Ancient Gold Mask)
# ======================================================================================

def build_gold_mask(mat_gold, mat_mount):
    col = bpy.data.collections.new("Relic_GoldMask")
    bpy.context.scene.collection.children.link(col)

    # Contoured hammered thin gold-foil mask shell with real cut-out hollow almond eye & mouth openings!
    mesh = bpy.data.meshes.new("GoldMaskFoil")
    obj = bpy.data.objects.new("GoldMaskFoil", mesh)
    link_obj(col, obj)
    bm = bmesh.new()

    nx, nz = 24, 18
    grid = []
    for iz in range(nz + 1):
        v = iz / nz
        row = []
        for ix in range(nx + 1):
            u = (ix / nx) * 2.0 - 1.0
            # Wide royal Shu gold mask silhouette (slightly wider across brow & cheeks, tapered jaw)
            half_w = 0.88 + 0.10 * math.sin(v * math.pi * 0.9) - 0.14 * (1.0 - v) ** 2
            x = u * half_w
            z = 0.48 + v * 1.18
            # Smooth organic curve wrapping back (+Y) + sharp triangular folded nose bridge (-Y)
            y = 0.34 * (u ** 2)
            # Prominent sharp folded gold nose ridge
            if 0.30 < v < 0.72 and abs(u) < 0.24:
                nose_u = max(0.0, 1.0 - abs(u) / 0.20)
                nose_v = math.sin(((v - 0.30) / 0.42) * math.pi)
                y -= 0.26 * (nose_u ** 1.4) * (nose_v ** 0.7)
            # Crisp raised brow arc
            brow = 0.06 * math.exp(-((v - 0.78) / 0.07) ** 2) * (1.0 - 0.2 * abs(u))
            # Subtle hand-hammered foil organic undulation
            wrinkle = 0.014 * math.sin(u * 14.0 + v * 9.0) * math.cos(v * 13.0)
            y -= (brow + wrinkle)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            u_mid = ((ix + 0.5) / nx) * 2.0 - 1.0
            v_mid = (iz + 0.5) / nz
            # Cut out hollow almond eye sockets!
            in_eye = ((abs(u_mid) - 0.44) / 0.23) ** 2 + ((v_mid - 0.62) / 0.095) ** 2 < 1.0
            # Cut out hollow solemn rectangular mouth slit!
            in_mouth = abs(u_mid) < 0.34 and 0.18 < v_mid < 0.26
            if in_eye or in_mouth:
                continue
            bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.045
    solid.offset = 0.5
    add_subsurf(obj, 1)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    shade_smooth_obj(obj)
    obj.data.materials.append(mat_gold)

    # Stylized curved hammered-gold side ears with pierced lobe accents
    for side in (-1, 1):
        ear_pts = [
            (side * 0.88, 0.30, 0.80, 0.055),
            (side * 1.12, 0.36, 0.96, 0.068),
            (side * 1.14, 0.38, 1.32, 0.062),
            (side * 0.90, 0.32, 1.44, 0.048),
        ]
        create_tube_curve(col, f"GoldMaskEar_{side}", ear_pts, bevel_res=5, mat=mat_gold)

    # Sleek minimalist museum exhibition mount stand
    create_beveled_box(col, "GoldMaskStandBase", (0.72, 0.48, 0.05), (0, 0.20, 0.025), bevel=0.012, mat=mat_mount)
    create_tube_curve(col, "GoldMaskStandRod", [(0, 0.22, 0.04, 0.028), (0, 0.22, 0.64, 0.024), (0, 0.14, 0.92, 0.020)], bevel_res=5, mat=mat_mount)

    return col


# ======================================================================================
# RELIC 5: 古蜀金杖 (Royal Ancient Gold Scepter)
# ======================================================================================

def build_gold_scepter(mat_gold, mat_mount):
    col = bpy.data.collections.new("Relic_GoldScepter")
    bpy.context.scene.collection.children.link(col)

    # Horizontal tapered hammered-gold royal scepter (length ~3.2m scale)
    scepter_prof = [
        (0.058, -1.60), (0.066, -1.52), (0.062, -1.05), (0.068, -1.00), (0.063, -0.95),
        (0.064, -0.45), (0.072, -0.40), (0.064, -0.35),
        (0.065, 0.35), (0.072, 0.40), (0.065, 0.45),
        (0.064, 1.00), (0.070, 1.05), (0.066, 1.52), (0.056, 1.60),
    ]
    rod = create_lathe_mesh(col, "ScepterGoldShaft", scepter_prof, segments=32, mat=mat_gold)
    rod.location = (0, 0, 0.48)
    rod.rotation_euler = (0, math.radians(90), 0)

    # Embossed 3D engraved royal rings (鱼鸟纹 / 戴冠人像段) along the golden scepter
    for rx in (-1.22, -0.70, -0.14, 0.14, 0.70, 1.22):
        band = create_lathe_mesh(
            col,
            f"ScepterReliefBand_{rx:.2f}",
            [(0.064, -0.05), (0.078, -0.03), (0.074, 0.0), (0.078, 0.03), (0.064, 0.05)],
            segments=28,
            mat=mat_gold,
        )
        band.location = (rx, 0, 0.48)
        band.rotation_euler = (0, math.radians(90), 0)

    # Pair of sleek museum Y-cradle display stands supporting the scepter horizontally
    for sx in (-0.92, 0.92):
        create_beveled_box(col, f"ScepterBase_{sx}", (0.28, 0.34, 0.04), (sx, 0, 0.02), bevel=0.01, mat=mat_mount)
        create_tube_curve(col, f"ScepterPost_{sx}", [(sx, 0, 0.03, 0.024), (sx, 0, 0.38, 0.020)], bevel_res=5, mat=mat_mount)
        cradle_pts = [
            (sx, -0.11, 0.50, 0.016),
            (sx, 0.0, 0.40, 0.020),
            (sx, 0.11, 0.50, 0.016),
        ]
        create_tube_curve(col, f"ScepterCradle_{sx}", cradle_pts, bevel_res=4, mat=mat_mount)

    return col


# ======================================================================================
# RELIC 6: 青铜太阳轮 (Five-Spoke Bronze Sun Wheel)
# ======================================================================================

def build_sun_wheel(mat_bronze, mat_gold, mat_mount):
    col = bpy.data.collections.new("Relic_SunWheel")
    bpy.context.scene.collection.children.link(col)

    wheel_z = 1.24
    # 1. Sculpted Convex Central Sun-Dome Hub (阳凸太阳圆心) facing -Y
    hub_prof = [
        (0.28, -0.05), (0.28, 0.02), (0.26, 0.10), (0.20, 0.17), (0.11, 0.22), (0.01, 0.24),
    ]
    hub = create_lathe_mesh(col, "SunWheelHub", hub_prof, segments=32, mat=mat_gold)
    hub.location = (0, 0, wheel_z)
    hub.rotation_euler = (math.radians(90), 0, 0)

    # Inner bronze sun-collar ring
    inner_ring = []
    for i in range(36):
        a = (i * 2.0 * math.pi) / 36.0
        inner_ring.append((math.cos(a) * 0.30, 0.0, wheel_z + math.sin(a) * 0.30, 0.055))
    create_tube_curve(col, "SunWheelInnerCollar", inner_ring, bevel_res=5, mat=mat_bronze, cyclic=True)

    # 2. Broad Sculpted Outer Halo Ring (外晕轮圈) + 10 Archaeological Rivet Bosses
    outer_ring = []
    for i in range(48):
        a = (i * 2.0 * math.pi) / 48.0
        outer_ring.append((math.cos(a) * 0.96, 0.0, wheel_z + math.sin(a) * 0.96, 0.085))
    create_tube_curve(col, "SunWheelOuterRim", outer_ring, bevel_res=6, mat=mat_bronze, cyclic=True)

    # 5 Tapered Radial Sun-Ray Spokes (五芒太阳辐射条)
    for s in range(5):
        ang = math.radians(90.0 + s * 72.0)
        ca, sa = math.cos(ang), math.sin(ang)
        spoke_pts = [
            (ca * 0.26, 0.0, wheel_z + sa * 0.26, 0.068),
            (ca * 0.60, -0.02, wheel_z + sa * 0.60, 0.058),
            (ca * 0.95, 0.0, wheel_z + sa * 0.95, 0.064),
        ]
        create_tube_curve(col, f"SunSpoke_{s}", spoke_pts, bevel_res=5, mat=mat_bronze)
        # Decorative boss stud at outer spoke junction + mid-rim ancient mounting bosses
        for off_deg in (0.0, 36.0):
            ba = math.radians(90.0 + s * 72.0 + off_deg)
            create_uv_sphere(
                col,
                f"SunRimBoss_{s}_{int(off_deg)}",
                0.048,
                (1.0, 0.6, 1.0),
                (math.cos(ba) * 0.96, -0.075, wheel_z + math.sin(ba) * 0.96),
                mat=mat_gold if off_deg == 0.0 else mat_bronze,
            )

    # Sleek vertical museum ring-cradle display stand
    create_beveled_box(col, "SunStandBase", (0.76, 0.44, 0.06), (0, 0, 0.03), bevel=0.015, mat=mat_mount)
    create_tube_curve(col, "SunStandNeck", [(0, 0.06, 0.05, 0.036), (0, 0.06, 0.28, 0.030)], bevel_res=5, mat=mat_mount)
    cradle = [
        (-0.32, 0.04, 0.36, 0.024),
        (0.0, 0.05, 0.25, 0.028),
        (0.32, 0.04, 0.36, 0.024),
    ]
    create_tube_curve(col, "SunStandCradle", cradle, bevel_res=5, mat=mat_mount)

    return col


# ======================================================================================
# JOIN, CLEAN UV UNWRAP, CYCLES PBR TEXTURE BAKE & DRACO WEBP GLB EXPORT
# ======================================================================================

def join_unwrap_bake_and_export(col, slug: str, metallic_default: float):
    """Joins all meshes in `col`, unwraps non-overlapping UVs, bakes 1024x1024 Cycles PBR maps
    (BaseColor with AO-crevice patina, Roughness, Tangent Normal), replaces procedural nodes with
    clean glTF-native Principled BSDF image textures, and exports Draco + WebP `.glb`."""
    t0 = time.time()
    objs = [o for o in col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()

    relic = bpy.context.view_layer.objects.active
    relic.name = f"Sanxingdui_{slug}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Clean micro-degenerates & unwrap clean non-overlapping UV atlas via lightmap_pack
    mesh = relic.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0002)
    bm.to_mesh(mesh)
    bm.free()

    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.active_index = 0

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.lightmap_pack(
        PREF_CONTEXT="ALL_FACES",
        PREF_PACK_IN_ONE=True,
        PREF_NEW_UVLAYER=False,
        PREF_BOX_DIV=32,
        PREF_MARGIN_DIV=0.14,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    # Prepare 3 baked 1024x1024 PBR images
    img_col = bpy.data.images.new(f"{slug}_BaseColor", TEX_RES, TEX_RES, alpha=False)
    img_col.colorspace_settings.name = "sRGB"
    img_rough = bpy.data.images.new(f"{slug}_Roughness", TEX_RES, TEX_RES, alpha=False)
    img_rough.colorspace_settings.name = "Non-Color"
    img_norm = bpy.data.images.new(f"{slug}_Normal", TEX_RES, TEX_RES, alpha=False)
    img_norm.colorspace_settings.name = "Non-Color"

    # Hide all other collections during bake so AO only self-occludes this relic!
    for other_col in bpy.context.scene.collection.children:
        other_col.hide_render = (other_col != col)
        other_col.hide_viewport = (other_col != col)

    bpy.ops.object.select_all(action="DESELECT")
    relic.select_set(True)
    bpy.context.view_layer.objects.active = relic

    scene = bpy.context.scene
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    def attach_target_and_bake(img, bake_type, pass_color_only=False):
        nodes = []
        saved_metallics = []
        for mat in relic.data.materials:
            if not mat or not mat.use_nodes:
                continue
            nt = mat.node_tree
            # Crucial Cycles PBR rule: DIFFUSE Color pass is attenuated by (1 - Metallic)!
            # Temporarily zero Metallic during pure BaseColor bake so 24K gold & bronze patina bake at 100% saturation!
            if pass_color_only:
                for n in nt.nodes:
                    if n.type == "BSDF_PRINCIPLED":
                        saved_metallics.append((n, n.inputs["Metallic"].default_value))
                        n.inputs["Metallic"].default_value = 0.0
            for n in nt.nodes:
                n.select = False
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = img
            tn.select = True
            nt.nodes.active = tn
            nodes.append((nt, tn))

        if pass_color_only:
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
        bpy.ops.object.bake(type=bake_type)
        for n, m_val in saved_metallics:
            n.inputs["Metallic"].default_value = m_val
        for nt, tn in nodes:
            nt.nodes.remove(tn)

    attach_target_and_bake(img_col, "DIFFUSE", pass_color_only=True)
    attach_target_and_bake(img_rough, "ROUGHNESS")
    attach_target_and_bake(img_norm, "NORMAL")

    # Pack baked images into .blend so they persist even after reopening
    img_col.pack()
    img_rough.pack()
    img_norm.pack()

    # Build unified clean glTF-native Principled BSDF material consuming our 3 baked PBR textures!
    final_mat = bpy.data.materials.new(name=f"Mat_Baked_{slug}")
    final_mat.use_nodes = True
    nt = final_mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Metallic"].default_value = metallic_default

    n_col = nt.nodes.new("ShaderNodeTexImage")
    n_col.image = img_col
    n_col.location = (-260, 260)

    n_rough = nt.nodes.new("ShaderNodeTexImage")
    n_rough.image = img_rough
    n_rough.location = (-260, 0)

    n_norm = nt.nodes.new("ShaderNodeTexImage")
    n_norm.image = img_norm
    n_norm.location = (-440, -260)

    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.location = (-140, -260)
    norm_map.inputs["Strength"].default_value = 0.85

    nt.links.new(n_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(n_rough.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(n_norm.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    relic.data.materials.clear()
    relic.data.materials.append(final_mat)

    # Center X/Y at origin & snap bottom Z=0 so every GLB is cleanly normalized out of the box!
    bbox = [relic.matrix_world @ Vector(c) for c in relic.bound_box]
    min_x = min(v.x for v in bbox)
    max_x = max(v.x for v in bbox)
    min_y = min(v.y for v in bbox)
    max_y = max(v.y for v in bbox)
    min_z = min(v.z for v in bbox)
    relic.location = (-(min_x + max_x) * 0.5, -(min_y + max_y) * 0.5, -min_z)
    bpy.ops.object.transform_apply(location=True)

    # Export Draco + WebP self-contained `.glb`
    glb_path = os.path.join(OUT_DIR, f"{slug}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = os.path.getsize(glb_path) / 1024.0
    print(f"[Relic Export] {slug}.glb -> {len(relic.data.polygons)} faces, {kb:.1f} KB ({time.time() - t0:.2f}s)", flush=True)
    return relic


def render_showcase_contact_sheet(relics):
    """Arranges all 6 baked relics on a dark studio plinth and renders a Cycles preview shot."""
    for c in bpy.context.scene.collection.children:
        c.hide_render = False
        c.hide_viewport = False

    studio = bpy.data.collections.new("ShowcaseStudio")
    bpy.context.scene.collection.children.link(studio)

    # Lay out the 6 relics nicely in 2 rows (normalized to ~2.4m visual height for the gallery shot)
    placements = [
        ("sacred-tree", (-3.8, 1.2, 0.0), 0.52),
        ("standing-figure", (0.0, 1.2, 0.0), 0.55),
        ("protruding-mask", (3.8, 1.2, 0.0), 0.85),
        ("gold-mask", (-3.2, -2.2, 0.0), 1.05),
        ("gold-scepter", (0.0, -2.2, 0.0), 0.95),
        ("sun-wheel", (3.2, -2.2, 0.0), 0.95),
    ]
    for slug, pos, sc in placements:
        obj = relics[slug]
        obj.location = pos
        obj.scale = (sc, sc, sc)

    # Dark velvet museum backdrop floor
    mat_bg = make_museum_mount_shader("Mat_StudioFloor")
    create_beveled_box(studio, "StudioFloor", (22, 16, 0.2), (0, 0, -0.1), bevel=0.0, mat=mat_bg)

    # Studio 3-point lighting
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.05, 0.07, 0.10, 1.0)
        bg.inputs["Strength"].default_value = 0.35

    def add_area(name, loc, target, energy, color, size):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        studio.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_area("KeyLight", (-4, -8, 7.5), (0, 0, 1.2), 1800, (1.0, 0.90, 0.72), 4.0)
    add_area("FillJade", (6, -6, 5.0), (0, 0, 1.2), 950, (0.55, 0.92, 0.86), 5.0)
    add_area("RimGold", (0, 7, 6.5), (0, 0, 1.5), 1400, (1.0, 0.82, 0.48), 6.0)

    cam_data = bpy.data.cameras.new("ShowcaseCam")
    cam_data.lens = 35.0
    cam_obj = bpy.data.objects.new("ShowcaseCam", cam_data)
    studio.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -10.8, 3.8))
    cam_obj.rotation_euler = (Vector((0.0, -0.2, 1.45)) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

    scene = bpy.context.scene
    scene.camera = cam_obj
    scene.view_settings.view_transform = "AgX"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 810
    scene.cycles.samples = 48
    scene.render.filepath = SHOWCASE_PREVIEW
    bpy.ops.render.render(write_still=True)
    print(f"[Showcase] Rendered 6-relic contact sheet -> {SHOWCASE_PREVIEW}", flush=True)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[Blender Project] Saved editable relics .blend -> {BLEND_OUT}", flush=True)


def main():
    clear_scene()
    configure_cycles_gpu()

    mat_bronze = make_ancient_bronze_shader("Mat_ShuBronze", patina_bias=0.58)
    mat_gold = make_hammered_gold_shader("Mat_ShuGold")
    mat_mount = make_museum_mount_shader("Mat_MuseumMount")

    specs = [
        ("sacred-tree", lambda: build_sacred_tree(mat_bronze, mat_gold, mat_mount), 0.72),
        ("standing-figure", lambda: build_standing_figure(mat_bronze, mat_gold, mat_mount), 0.70),
        ("protruding-mask", lambda: build_protruding_mask(mat_bronze, mat_gold, mat_mount), 0.70),
        ("gold-mask", lambda: build_gold_mask(mat_gold, mat_mount), 0.92),
        ("gold-scepter", lambda: build_gold_scepter(mat_gold, mat_mount), 0.92),
        ("sun-wheel", lambda: build_sun_wheel(mat_bronze, mat_gold, mat_mount), 0.72),
    ]

    relics = {}
    for slug, builder, metallic in specs:
        col = builder()
        relics[slug] = join_unwrap_bake_and_export(col, slug, metallic)

    render_showcase_contact_sheet(relics)
    print("[DONE] All 6 sculpted high-poly Sanxingdui GLB relics baked & exported!", flush=True)


if __name__ == "__main__":
    main()
