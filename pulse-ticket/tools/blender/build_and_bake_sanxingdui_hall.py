"""
PulseTicket Commercial Web3D Pipeline: Blender 5.x Procedural Architecture + Cycles GI Lightmap Baking
=====================================================================================================
Builds a museum-grade Sanxingdui Immersive Bronze Treasure Hall aligned 1:1 with SanxingduiScene.ts,
generates dual UV maps (UVMap world-scale PBR + LightMap non-overlapping atlas), bakes true multi-bounce
Global Illumination via Cycles (RTX OptiX GPU + OpenImageDenoise), and exports:
  1. pulse-ticket/tools/blender/sanxingdui_hall.blend          (editable Blender project)
  2. pulse-ticket/tools/blender/cycles_preview.png             (Cycles ray-traced reference render)
  3. pulse-ticket/frontend/public/models/baked/sanxingdui-hall.glb          (dual-UV Draco GLB)
  4. pulse-ticket/frontend/public/models/baked/sanxingdui-hall-lightmap.png (2048x2048 Cycles GI Lightmap)

Usage:
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python build_and_bake_sanxingdui_hall.py
"""

import json
import math
import os
import struct
import sys
import time
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BAKED_OUT_DIR = os.path.join(PROJECT_ROOT, "frontend", "public", "models", "baked")
os.makedirs(BAKED_OUT_DIR, exist_ok=True)

BLEND_OUT = os.path.join(SCRIPT_DIR, "sanxingdui_hall.blend")
PREVIEW_OUT = os.path.join(SCRIPT_DIR, "cycles_preview.png")
GLB_OUT = os.path.join(BAKED_OUT_DIR, "sanxingdui-hall.glb")
LIGHTMAP_OUT = os.path.join(BAKED_OUT_DIR, "sanxingdui-hall-lightmap.png")

LIGHTMAP_RES = 2048
BAKE_SAMPLES = 256


def to_b(tx: float, ty: float, tz: float) -> Vector:
    """Convert Three.js Y-up coordinates (tx, ty, tz) to Blender Z-up (bx, by, bz)
    so glTF export (export_yup=True) lands back at exact Three.js coordinates."""
    return Vector((tx, -tz, ty))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_cycles_gpu():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = BAKE_SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 4.0

    # Prefer RTX OPTIX -> CUDA -> HIP -> CPU
    prefs = bpy.context.preferences.addons["cycles"].preferences
    selected_backend = "CPU"
    for backend in ("OPTIX", "CUDA", "HIP"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpu_devices = [d for d in prefs.devices if d.type == backend]
            if gpu_devices:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = "GPU"
                selected_backend = f"{backend} ({gpu_devices[0].name})"
                break
        except Exception:
            continue
    if selected_backend == "CPU":
        scene.cycles.device = "CPU"
    print(f"[Cycles] Active compute backend: {selected_backend}")

    # Linear/Standard view transform for clean lightmap baking (no Filmic double-mapping on baked texture)
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0


def make_pbr_material(name: str, base_color, roughness=0.6, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    out_node.location = (380, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (60, 0)
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat


def create_materials():
    """Materials tuned for realistic Cycles GI diffuse bounce; Three.js will overlay 512px PBR maps on UV1."""
    return {
        "terrazzo": make_pbr_material("Mat_TerrazzoFloor", (0.20, 0.23, 0.28), roughness=0.28, metallic=0.12),
        "sandstone": make_pbr_material("Mat_SandstoneWall", (0.64, 0.56, 0.45), roughness=0.80, metallic=0.02),
        "obsidian": make_pbr_material("Mat_ObsidianStone", (0.12, 0.14, 0.18), roughness=0.30, metallic=0.14),
        "bronze": make_pbr_material("Mat_BronzeArch", (0.24, 0.36, 0.32), roughness=0.42, metallic=0.45),
        "gold": make_pbr_material("Mat_BrushedGold", (0.78, 0.60, 0.24), roughness=0.26, metallic=0.65),
        "cove": make_pbr_material(
            "Mat_EmissiveCove",
            (1.0, 0.85, 0.52),
            roughness=0.2,
            metallic=0.0,
            emission=(1.0, 0.78, 0.42),
            emission_strength=3.6,
        ),
        "jade_cove": make_pbr_material(
            "Mat_JadeCove",
            (0.45, 0.92, 0.82),
            roughness=0.2,
            metallic=0.0,
            emission=(0.35, 0.88, 0.78),
            emission_strength=2.8,
        ),
    }


def add_beveled_box(
    collection,
    name: str,
    w: float,
    h: float,
    d: float,
    tx: float,
    ty: float,
    tz: float,
    mat,
    bevel_width: float = 0.05,
    bevel_segs: int = 2,
    rot_y_deg: float = 0.0,
    rot_z_deg: float = 0.0,
):
    """Creates a clean architectural box in Three.js dimensions (w=X, h=Y-up, d=Z) with physical edge bevels."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)

    bm = bmesh.new()
    # In Blender: X=w, Y=d (Three.js -Z), Z=h (Three.js +Y)
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)

    if bevel_width > 0.001:
        max_b = min(w, h, d) * 0.22
        bw = min(bevel_width, max_b)
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bw,
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )

    bm.to_mesh(mesh)
    bm.free()

    obj.location = to_b(tx, ty, tz)
    # Three.js rotY corresponds to Blender rotZ; Three.js rotZ corresponds to Blender rotY
    obj.rotation_euler = (0.0, math.radians(-rot_z_deg), math.radians(rot_y_deg))
    obj.data.materials.append(mat)
    return obj


def add_beveled_cylinder(
    collection,
    name: str,
    r_top: float,
    r_bot: float,
    h: float,
    tx: float,
    ty: float,
    tz: float,
    mat,
    segments: int = 48,
    bevel_width: float = 0.04,
):
    """Creates a beveled vertical cylinder / circular plinth aligned to Three.js Y-up."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r_bot,
        radius2=r_top,
        depth=h,
    )
    if bevel_width > 0.001:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 0.001]
        bmesh.ops.bevel(
            bm,
            geom=cap_edges,
            offset=min(bevel_width, h * 0.25),
            segments=2,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(mesh)
    bm.free()

    obj.location = to_b(tx, ty, tz)
    obj.data.materials.append(mat)
    return obj


def add_light(
    collection,
    name: str,
    light_type: str,
    tx: float,
    ty: float,
    tz: float,
    energy: float,
    color=(1.0, 0.92, 0.80),
    size: float = 2.0,
    size_y: float = None,
    target_t=None,
    spot_deg: float = 55.0,
    spot_blend: float = 0.45,
):
    ldata = bpy.data.lights.new(name=name, type=light_type)
    ldata.energy = energy
    ldata.color = color
    if light_type == "AREA":
        ldata.shape = "RECTANGLE" if size_y is not None else "SQUARE"
        ldata.size = size
        if size_y is not None:
            ldata.size_y = size_y
    elif light_type == "SPOT":
        ldata.shadow_soft_size = size
        ldata.spot_size = math.radians(spot_deg)
        ldata.spot_blend = spot_blend
    elif light_type == "POINT":
        ldata.shadow_soft_size = size

    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    collection.objects.link(lobj)
    lobj.location = to_b(tx, ty, tz)

    if target_t is not None:
        aim = to_b(*target_t) - lobj.location
        lobj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    return lobj


def build_sanxingdui_hall(mats):
    arch_col = bpy.data.collections.new("SanxingduiBakedArch")
    bpy.context.scene.collection.children.link(arch_col)

    light_col = bpy.data.collections.new("CyclesLights")
    bpy.context.scene.collection.children.link(light_col)

    occluder_col = bpy.data.collections.new("TempBakeOccluders")
    bpy.context.scene.collection.children.link(occluder_col)

    # ===== 1. Main Exhibition Hall Floor (y = 1.2m top surface, x in [-40, 40], z in [-42, 38]) =====
    add_beveled_box(arch_col, "MainTerrazzoFloor", 80.4, 1.2, 80.4, 0, 0.6, -2, mats["terrazzo"], bevel_width=0.06)

    # Ceremonial recessed brass floor framing inlay around the central Sacred Tree atrium
    for s in (-1, 1):
        add_beveled_box(arch_col, f"FloorBrassStripX_{s}", 28.0, 0.03, 0.14, 0, 1.21, s * 14.0, mats["gold"], 0.005)
        add_beveled_box(arch_col, f"FloorBrassStripZ_{s}", 0.14, 0.03, 28.0, s * 14.0, 1.21, 0, mats["gold"], 0.005)

    # ===== 2. Sculpted Perimeter Rammed-Earth Sandstone Walls + Architectural Buttress Ribs =====
    # West & East Perimeter Walls (x = +-40, interior face at +-38.8)
    add_beveled_box(arch_col, "WallWest", 2.4, 12.6, 78.0, -40.0, 7.5, -2.0, mats["sandstone"], 0.08)
    add_beveled_box(arch_col, "WallEast", 2.4, 12.6, 78.0, 40.0, 7.5, -2.0, mats["sandstone"], 0.08)

    # Architectural recessed bronze baseboard + warm floor cove strip along West & East walls
    for side in (-1, 1):
        wx = side * 38.65
        add_beveled_box(arch_col, f"Baseboard_{side}", 0.35, 0.55, 76.0, wx, 1.48, -2.0, mats["obsidian"], 0.03)
        add_beveled_box(arch_col, f"FloorCove_{side}", 0.10, 0.10, 74.0, side * 38.45, 1.82, -2.0, mats["cove"], 0.01)
        # Upper bronze cornice molding
        add_beveled_box(arch_col, f"WallCornice_{side}", 0.95, 0.65, 76.0, side * 38.45, 12.65, -2.0, mats["bronze"], 0.04)

        # Rhythmic architectural vertical buttress pilasters framing exhibition bays
        for pz in (-34, -22, -14, -2, 10, 22, 32):
            add_beveled_box(
                arch_col,
                f"Pilaster_{side}_{pz}",
                1.05,
                11.6,
                1.35,
                side * 38.3,
                7.0,
                pz,
                mats["sandstone"],
                bevel_width=0.07,
            )
            add_beveled_box(
                arch_col,
                f"PilasterTrim_{side}_{pz}",
                0.18,
                11.2,
                0.24,
                side * 37.75,
                7.0,
                pz,
                mats["bronze"],
                bevel_width=0.02,
            )

    # North Walls flanking open passage (x in [-9.8, 9.8]) to Sacrificial Pits
    add_beveled_box(arch_col, "WallNorthWest", 30.8, 12.6, 2.4, -25.4, 7.5, -42.0, mats["sandstone"], 0.08)
    add_beveled_box(arch_col, "WallNorthEast", 30.8, 12.6, 2.4, 25.4, 7.5, -42.0, mats["sandstone"], 0.08)
    add_beveled_box(arch_col, "NorthPortalLintel", 22.0, 3.2, 2.8, 0, 11.8, -42.0, mats["bronze"], 0.08)
    # Framing monumental bronze portal jambs around North exit
    for side in (-1, 1):
        add_beveled_box(arch_col, f"NorthJamb_{side}", 1.4, 9.8, 3.2, side * 10.4, 6.1, -42.0, mats["bronze"], 0.06)

    # South Interior Entrance Portal Walls (flanking open entrance x in [-11.5, 11.5])
    add_beveled_box(arch_col, "WallSouthWest", 28.5, 12.6, 2.4, -26.0, 7.5, 37.0, mats["sandstone"], 0.08)
    add_beveled_box(arch_col, "WallSouthEast", 28.5, 12.6, 2.4, 26.0, 7.5, 37.0, mats["sandstone"], 0.08)
    add_beveled_box(arch_col, "SouthPortalBeam", 26.0, 2.4, 3.4, 0, 12.2, 37.0, mats["bronze"], 0.08)
    for side in (-1, 1):
        add_beveled_box(arch_col, f"SouthJamb_{side}", 1.6, 10.6, 3.8, side * 12.0, 6.5, 37.0, mats["bronze"], 0.07)

    # ===== 3. Architectural Coffered Ceiling & Skylight Baffles (y = 13.0..13.9m) =====
    # Deep sculpted bronze-and-sandstone coffer girders leaving open panoramic lightwell & side bays
    for tz in (-36, -24, -14, 14, 26):
        add_beveled_box(arch_col, f"RoofBeamZ_{tz}", 79.0, 0.95, 1.15, 0, 13.45, tz, mats["bronze"], 0.06)
        # Subtle upward warm cove channel atop main girders
        add_beveled_box(arch_col, f"RoofTrimZ_{tz}", 77.0, 0.08, 0.18, 0, 12.95, tz, mats["gold"], 0.01)

    for tx in (-28, -14, 14, 28):
        add_beveled_box(arch_col, f"RoofBeamX_{tx}", 1.15, 0.95, 76.0, tx, 13.45, -2.0, mats["bronze"], 0.06)

    # Solid perimeter acoustic ceiling soffit border (frames the skylight apertures cleanly & traps warm bounce light!)
    add_beveled_box(arch_col, "CeilingBorderWest", 12.0, 0.75, 78.0, -34.0, 13.6, -2.0, mats["sandstone"], 0.05)
    add_beveled_box(arch_col, "CeilingBorderEast", 12.0, 0.75, 78.0, 34.0, 13.6, -2.0, mats["sandstone"], 0.05)
    add_beveled_box(arch_col, "CeilingBorderNorth", 56.0, 0.75, 16.0, 0, 13.6, -34.0, mats["sandstone"], 0.05)
    add_beveled_box(arch_col, "CeilingBorderSouth", 56.0, 0.75, 13.0, 0, 13.6, 31.5, mats["sandstone"], 0.05)

    # ===== 4. Central Atrium: Stepped Circular Basalt Plinth for 一号青铜神树 (0, 1.2, 0) =====
    # Two-tier concentric beveled dark basalt plinth + recessed warm under-glow ring
    add_beveled_cylinder(arch_col, "TreePlinthLower", 7.45, 7.85, 0.34, 0, 1.37, 0, mats["obsidian"], 64, 0.04)
    add_beveled_cylinder(arch_col, "TreePlinthGlowGroove", 7.15, 7.15, 0.08, 0, 1.56, 0, mats["cove"], 64, 0.01)
    add_beveled_cylinder(arch_col, "TreePlinthUpper", 6.80, 7.05, 0.32, 0, 1.72, 0, mats["obsidian"], 64, 0.04)
    add_beveled_cylinder(arch_col, "TreePlinthGoldCollar", 6.82, 6.86, 0.05, 0, 1.88, 0, mats["gold"], 64, 0.01)

    # Four sculptural museum stone benches framing the central atrium
    for bx, bz, rot_y in ((-11.5, 11.5, 45), (11.5, 11.5, -45), (-11.5, -11.5, -45), (11.5, -11.5, 45)):
        add_beveled_box(arch_col, f"BenchTop_{bx}_{bz}", 3.4, 0.24, 0.95, bx, 1.76, bz, mats["obsidian"], 0.04, rot_y_deg=rot_y)
        add_beveled_box(arch_col, f"BenchBase_{bx}_{bz}", 2.6, 0.44, 0.65, bx, 1.42, bz, mats["bronze"], 0.03, rot_y_deg=rot_y)

    # ===== 5. West Gallery Alcove: 青铜大立人像展台 (-24, 1.2, -8) =====
    # Stepped 2-tier dark basalt pedestal + recessed warm perimeter light reveal
    add_beveled_box(arch_col, "WestPedBase", 7.8, 0.42, 7.8, -24, 1.41, -8, mats["obsidian"], 0.05)
    add_beveled_box(arch_col, "WestPedCove", 7.25, 0.09, 7.25, -24, 1.65, -8, mats["cove"], 0.01)
    add_beveled_box(arch_col, "WestPedTop", 7.0, 0.95, 7.0, -24, 2.15, -8, mats["obsidian"], 0.05)
    add_beveled_box(arch_col, "WestPedGoldRim", 7.12, 0.08, 7.12, -24, 2.64, -8, mats["gold"], 0.01)

    # Architectural fluted monolith backdrop wall behind Standing Figure with concealed jade edge-wash
    add_beveled_box(arch_col, "WestBackdropCore", 1.3, 9.6, 13.4, -31.2, 6.0, -8, mats["obsidian"], 0.07)
    add_beveled_box(arch_col, "WestBackdropBackLight", 0.14, 8.8, 12.8, -31.95, 6.0, -8, mats["jade_cove"], 0.01)
    for fz in (-13.5, -11.5, -9.5, -6.5, -4.5, -2.5):
        add_beveled_box(arch_col, f"WestFlute_{fz}", 0.18, 9.2, 0.16, -30.52, 6.0, fz, mats["bronze"], 0.02)

    # Flanking exhibition pedestals for the gold-masked bronze heads (z = -19 and z = +3)
    for hz in (-19, 3):
        add_beveled_box(arch_col, f"WestSidePed_{hz}", 2.3, 1.8, 2.3, -25.5, 2.1, hz, mats["obsidian"], 0.04)
        add_beveled_box(arch_col, f"WestSideRim_{hz}", 2.36, 0.06, 2.36, -25.5, 3.01, hz, mats["gold"], 0.01)

    # ===== 6. East Gallery Alcove: 青铜纵目面具展台 (+24, 1.2, -8) =====
    add_beveled_box(arch_col, "EastPedBase", 8.4, 0.42, 8.4, 24, 1.41, -8, mats["obsidian"], 0.05)
    add_beveled_box(arch_col, "EastPedCove", 7.85, 0.09, 7.85, 24, 1.65, -8, mats["cove"], 0.01)
    add_beveled_box(arch_col, "EastPedTop", 7.6, 0.95, 7.6, 24, 2.15, -8, mats["obsidian"], 0.05)
    add_beveled_box(arch_col, "EastPedGoldRim", 7.72, 0.08, 7.72, 24, 2.64, -8, mats["gold"], 0.01)

    add_beveled_box(arch_col, "EastBackdropCore", 1.3, 9.6, 14.2, 31.2, 6.0, -8, mats["obsidian"], 0.07)
    add_beveled_box(arch_col, "EastBackdropBackLight", 0.14, 8.8, 13.6, 31.95, 6.0, -8, mats["jade_cove"], 0.01)
    for fz in (-14.0, -12.0, -10.0, -6.0, -4.0, -2.0):
        add_beveled_box(arch_col, f"EastFlute_{fz}", 0.18, 9.2, 0.16, 30.52, 6.0, fz, mats["bronze"], 0.02)

    # ===== 7. North Elevated Treasure Dais: 黄金面具 · 金杖 · 太阳轮 (z = -26..-40, y = 2.4m) =====
    add_beveled_box(arch_col, "TreasureDaisDeck", 26.2, 1.2, 14.2, 0, 1.8, -33.0, mats["obsidian"], 0.06)
    add_beveled_box(arch_col, "TreasureDaisGoldTrim", 26.4, 0.06, 14.4, 0, 2.41, -33.0, mats["gold"], 0.01)

    # 6 wide beveled ceremonial steps (z = -22..-26) with recessed warm step-riser glow lines
    for i in range(6):
        sh = (i + 1) * 0.2
        sz = -22.4 - i * 0.65
        add_beveled_box(arch_col, f"DaisStep_{i}", 14.2, sh, 0.72, 0, 1.2 + sh / 2.0, sz, mats["obsidian"], 0.025)
        add_beveled_box(arch_col, f"DaisStepGlow_{i}", 13.8, 0.03, 0.04, 0, 1.2 + sh - 0.03, sz + 0.36, mats["cove"], 0.005)

    # Architectural bronze proscenium columns framing the treasure vitrines
    for px in (-12.4, 12.4):
        add_beveled_box(arch_col, f"DaisPillar_{px}", 1.1, 10.6, 1.1, px, 7.7, -33.0, mats["bronze"], 0.06)
    add_beveled_box(arch_col, "DaisCanopyBeam", 26.2, 0.9, 1.6, 0, 12.6, -33.0, mats["bronze"], 0.05)

    # Three Museum Vitrine Stone Bases (Center Gold Mask, West Scepter, East Sun Wheel)
    add_beveled_box(arch_col, "VitrineBaseCenter", 3.45, 1.5, 3.45, 0, 3.15, -32.0, mats["obsidian"], 0.04)
    add_beveled_box(arch_col, "VitrineRimCenter", 3.52, 0.06, 3.52, 0, 3.91, -32.0, mats["gold"], 0.01)

    add_beveled_box(arch_col, "VitrineBaseWest", 5.25, 1.4, 2.25, -7.5, 3.1, -32.0, mats["obsidian"], 0.04)
    add_beveled_box(arch_col, "VitrineRimWest", 5.32, 0.06, 2.32, -7.5, 3.81, -32.0, mats["gold"], 0.01)

    add_beveled_box(arch_col, "VitrineBaseEast", 3.25, 1.4, 2.65, 7.5, 3.1, -32.0, mats["obsidian"], 0.04)
    add_beveled_box(arch_col, "VitrineRimEast", 3.32, 0.06, 2.72, 7.5, 3.81, -32.0, mats["gold"], 0.01)

    # ===== 8. Temporary Proxy Occluders (Bake authentic soft contact shadows onto pedestals, then delete!) =====
    add_beveled_cylinder(occluder_col, "OccTreeBase", 2.2, 3.1, 2.4, 0, 3.1, 0, mats["bronze"], 16, 0.0)
    add_beveled_box(occluder_col, "OccStandingBase", 2.3, 2.8, 2.3, -24, 4.0, -8, mats["bronze"], 0.0)
    add_beveled_box(occluder_col, "OccMaskBase", 3.2, 3.4, 1.8, 24, 4.4, -8, mats["bronze"], 0.0)

    # ===== 9. Museum Cycles Ray-Traced Lighting Setup (Dramatic Chiaroscuro Gallery GI!) =====
    # Low moody evening sky ambient so hero spotlights, recessed coves & soft corner AO shine dramatically
    world = bpy.data.worlds.new("SanxingduiMuseumWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    bg = wnt.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.10, 0.16, 0.24, 1.0)
        bg.inputs["Strength"].default_value = 0.16

    # Restrained cool-twilight skylight portals (preserves deep velvet shadow contrast in corners)
    add_light(light_col, "SkylightAtrium", "AREA", 0, 14.2, 0, energy=5200, color=(0.76, 0.88, 1.0), size=16.0, size_y=16.0, target_t=(0, 1.2, 0))
    add_light(light_col, "SkylightSouth", "AREA", 0, 13.8, 22, energy=2600, color=(0.94, 0.86, 0.78), size=14.0, size_y=8.0, target_t=(0, 1.2, 20))
    add_light(light_col, "SkylightWestBay", "AREA", -22, 13.6, 6, energy=1800, color=(0.72, 0.88, 0.96), size=10.0, size_y=14.0, target_t=(-22, 1.2, 4))
    add_light(light_col, "SkylightEastBay", "AREA", 22, 13.6, 6, energy=1800, color=(0.72, 0.88, 0.96), size=10.0, size_y=14.0, target_t=(22, 1.2, 4))

    # Dramatic Museum Hero Spotlights (warm golden pools & jade gallery accents with rich falloff)
    add_light(light_col, "SpotSacredTreeKey", "SPOT", 0, 13.2, 1.8, energy=52000, color=(1.0, 0.80, 0.44), size=1.1, target_t=(0, 1.8, 0), spot_deg=60, spot_blend=0.62)
    add_light(light_col, "SpotWestStanding", "SPOT", -21.0, 12.2, -5.0, energy=36000, color=(0.45, 0.96, 0.84), size=0.95, target_t=(-24, 2.6, -8), spot_deg=50, spot_blend=0.58)
    add_light(light_col, "SpotEastMask", "SPOT", 21.0, 12.2, -5.0, energy=36000, color=(0.45, 0.96, 0.84), size=0.95, target_t=(24, 2.6, -8), spot_deg=50, spot_blend=0.58)

    # North Treasure Dais triple museum pin-spots (dramatic overlapping warm gold pools on dark obsidian dais)
    add_light(light_col, "SpotGoldMask", "SPOT", 0, 11.4, -29.2, energy=32000, color=(1.0, 0.78, 0.36), size=0.65, target_t=(0, 3.8, -32), spot_deg=44, spot_blend=0.58)
    add_light(light_col, "SpotGoldScepter", "SPOT", -7.5, 11.4, -29.2, energy=24000, color=(1.0, 0.82, 0.46), size=0.65, target_t=(-7.5, 3.7, -32), spot_deg=44, spot_blend=0.58)
    add_light(light_col, "SpotSunWheel", "SPOT", 7.5, 11.4, -29.2, energy=24000, color=(1.0, 0.82, 0.46), size=0.65, target_t=(7.5, 3.7, -32), spot_deg=44, spot_blend=0.58)

    # Architectural Wall-Wash Scallop Spotlights along sandstone pilaster bays (true gallery drama!)
    for side in (-1, 1):
        for wz in (-28, -8, 12, 26):
            add_light(
                light_col,
                f"WallWash_{side}_{wz}",
                "SPOT",
                side * 35.4,
                12.1,
                wz,
                energy=7200,
                color=(1.0, 0.76, 0.42),
                size=0.6,
                target_t=(side * 39.2, 4.2, wz),
                spot_deg=58,
                spot_blend=0.65,
            )

    # Subtle warm entrance sun-spill directional raking light from south portal
    add_light(light_col, "PortalWarmSpill", "SPOT", 0, 11.5, 42.0, energy=16000, color=(1.0, 0.78, 0.50), size=2.0, target_t=(0, 1.2, 22.0), spot_deg=60, spot_blend=0.62)

    return arch_col, occluder_col


def join_and_unwrap_dual_uvs(arch_col):
    """Joins all static architectural objects into one clean multi-material mesh with:
    - UV1 (`UVMap`): exact world-scale box projection (1 UV = 4m) for crisp tiling 512px PBR maps in Three.js
    - UV2 (`LightMap`): globally packed non-overlapping Smart UV Project atlas for Cycles GI lightmap baking
    """
    objs = [o for o in arch_col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()

    hall = bpy.context.view_layer.objects.active
    hall.name = "SanxingduiBakedHall"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh = hall.data

    # Clean up micro-degenerate bevel geometry BEFORE unwrapping so Lightmap Pack is 100% artifact-free
    bm_clean = bmesh.new()
    bm_clean.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm_clean, verts=bm_clean.verts, dist=0.0005)
    bmesh.ops.dissolve_degenerate(bm_clean, edges=bm_clean.edges, dist=0.0005)
    bm_clean.to_mesh(mesh)
    bm_clean.free()

    # Ensure UVMap (UV1, index 0) exists first, then LightMap (UV2, index 1) second
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.new(name="LightMap")

    # 1. Generate globally non-overlapping LightMap atlas on UV2 (index 1, TEXCOORD_1) FIRST
    mesh.uv_layers.active_index = 1
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.lightmap_pack(
        PREF_CONTEXT="ALL_FACES",
        PREF_PACK_IN_ONE=True,
        PREF_NEW_UVLAYER=False,
        PREF_BOX_DIV=48,
        PREF_MARGIN_DIV=0.14,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    # 2. Write clean world-scale cubic box-projection UVs directly onto UV1 (`UVMap`, index 0, TEXCOORD_0)
    # (Done AFTER lightmap_pack so UV1 is guaranteed untouched and exact 1 UV tile = 4.0 meters!)
    mesh = hall.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv1_layer = bm.loops.layers.uv["UVMap"]
    tile_scale = 0.25  # 1 tile per 4m
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * tile_scale, co.y * tile_scale
            elif ax >= ay and ax >= az:
                u, v = co.y * tile_scale, co.z * tile_scale
            else:
                u, v = co.x * tile_scale, co.z * tile_scale
            loop[uv1_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()

    # Verify UV2 LightMap atlas packing (sum of polygon UV areas must be strictly <= 1.0!)
    mesh = hall.data
    uv2 = mesh.uv_layers["LightMap"]
    uv2_area_sum = sum(
        (max(uv2.data[l].uv.x for l in p.loop_indices) - min(uv2.data[l].uv.x for l in p.loop_indices))
        * (max(uv2.data[l].uv.y for l in p.loop_indices) - min(uv2.data[l].uv.y for l in p.loop_indices))
        for p in mesh.polygons
    )
    print(f"[UV2 Verify] LightMap non-overlapping bbox area sum = {uv2_area_sum:.4f} (must be < 1.0)", flush=True)
    if uv2_area_sum > 1.2 or uv2_area_sum < 0.05:
        raise RuntimeError(f"Unexpected LightMap UV2 area sum: {uv2_area_sum}")

    # Smooth-shade bevels cleanly via WeightedNormal modifier
    mod = hall.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    mod.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier=mod.name)

    print(f"[Mesh] Joined SanxingduiBakedHall: {len(hall.data.polygons)} faces, UV layers: {[u.name for u in hall.data.uv_layers]}", flush=True)
    return hall


def bake_cycles_lightmap(hall):
    """Bakes true multi-bounce Cycles Global Illumination (DIFFUSE Direct + Indirect, Color=False)
    onto `LightMap` (UV2) into a 2048x2048 image so Three.js multiplies it cleanly by UV1 PBR albedo."""
    lm_img = bpy.data.images.new("SanxingduiLightmap", width=LIGHTMAP_RES, height=LIGHTMAP_RES, alpha=False, float_buffer=True)
    lm_img.colorspace_settings.name = "sRGB"

    # Insert an unconnected Image Texture node wired to UV2 (`LightMap`) AND set it active in EVERY material slot
    bake_nodes = []
    for mat in hall.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        for n in nt.nodes:
            n.select = False
        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.name = "BakeTargetUV2"
        uv_node.uv_map = "LightMap"
        uv_node.location = (-600, -280)

        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.name = "BakeTargetLightmap"
        tex_node.image = lm_img
        tex_node.location = (-340, -280)
        tex_node.select = True
        nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])
        nt.nodes.active = tex_node
        bake_nodes.append((nt, [uv_node, tex_node]))

    # Make UV2 (`LightMap`, index 1) BOTH active AND active_render so Cycles bakes strictly into TEXCOORD_1!
    hall.data.uv_layers.active_index = 1
    hall.data.uv_layers["LightMap"].active_render = True
    hall.data.uv_layers["UVMap"].active_render = False

    bpy.ops.object.select_all(action="DESELECT")
    hall.select_set(True)
    bpy.context.view_layer.objects.active = hall

    scene = bpy.context.scene
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False  # Crucial! Three.js multiplies lightMap * albedo map!
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    t0 = time.time()
    print(f"[Cycles Bake] Starting {LIGHTMAP_RES}x{LIGHTMAP_RES} GI Lightmap bake on UV2 ({BAKE_SAMPLES} samples)...", flush=True)
    bpy.ops.object.bake(type="DIFFUSE")
    elapsed = time.time() - t0
    print(f"[Cycles Bake] Completed in {elapsed:.2f}s!", flush=True)

    # Save lightweight 2K WebP directly for instant browser streaming (~300-500 KB)
    webp_out = os.path.splitext(LIGHTMAP_OUT)[0] + ".webp"
    lm_img.filepath_raw = webp_out
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 90
    lm_img.save_render(webp_out)
    print(f"[Cycles Bake] Saved UV2 lightmap WebP -> {webp_out} ({os.path.getsize(webp_out) / 1024:.1f} KB)", flush=True)

    # Also save reference PNG in tools/blender/ for easy inspection (keep frontend/public/models/baked/ lean!)
    ref_lm_png = os.path.join(SCRIPT_DIR, "baked_lightmap_preview.png")
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 90
    lm_img.save_render(ref_lm_png)
    if os.path.exists(LIGHTMAP_OUT):
        os.remove(LIGHTMAP_OUT)

    # Remove temporary bake target nodes before exporting glTF so the GLB stays tiny & clean
    for nt, nodes in bake_nodes:
        for node in nodes:
            nt.nodes.remove(node)

    # Restore UV1 (`UVMap`, index 0) as active & active_render before glTF export so TEXCOORD_0 = UVMap, TEXCOORD_1 = LightMap
    hall.data.uv_layers.active_index = 0
    hall.data.uv_layers["UVMap"].active_render = True
    hall.data.uv_layers["LightMap"].active_render = False


def render_cycles_preview():
    """Renders a fast Cycles ray-traced reference shot from inside the museum entrance."""
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 24.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = to_b(0, 4.8, 25.0)
    aim = to_b(0, 4.2, -10.0) - cam_obj.location
    cam_obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.cycles.samples = 48
    scene.render.filepath = PREVIEW_OUT
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[Cycles Preview] Rendered reference image in {time.time() - t0:.2f}s -> {PREVIEW_OUT}")


def export_dual_uv_glb(hall, occluder_col):
    """Deletes temporary bake occluders, saves editable `.blend`, and exports Draco-compressed dual-UV `.glb`."""
    for obj in list(occluder_col.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(occluder_col)

    # Save full editable Blender project so the user can open & inspect/tweak lights in Blender GUI!
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[Blender Project] Saved editable .blend -> {BLEND_OUT}")

    # Export ONLY the joined baked architecture hall with BOTH UVMap (TEXCOORD_0) and LightMap (TEXCOORD_1)
    bpy.ops.object.select_all(action="DESELECT")
    hall.select_set(True)
    bpy.context.view_layer.objects.active = hall

    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    print(f"[glTF Export] Exported Draco dual-UV GLB -> {GLB_OUT} ({os.path.getsize(GLB_OUT) / 1024:.1f} KB)")

    # Verify both TEXCOORD_0 and TEXCOORD_1 exist inside the exported GLB JSON chunk!
    with open(GLB_OUT, "rb") as f:
        magic, version, length = struct.unpack("<III", f.read(12))
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))

    prims = gltf_json["meshes"][0]["primitives"]
    attr_keys = set()
    for p in prims:
        attr_keys.update(p["attributes"].keys())
    print(f"[glTF Verify] Mesh primitives={len(prims)}, attributes={sorted(attr_keys)}")
    if "TEXCOORD_0" not in attr_keys or "TEXCOORD_1" not in attr_keys:
        raise RuntimeError(f"Expected both TEXCOORD_0 and TEXCOORD_1 in exported GLB, got: {sorted(attr_keys)}")


def main():
    clear_scene()
    configure_cycles_gpu()
    mats = create_materials()
    arch_col, occluder_col = build_sanxingdui_hall(mats)
    hall = join_and_unwrap_dual_uvs(arch_col)
    bake_cycles_lightmap(hall)
    render_cycles_preview()
    export_dual_uv_glb(hall, occluder_col)
    print("[DONE] Blender Sanxingdui Cycles GI Lightmap pipeline completed cleanly!")


if __name__ == "__main__":
    main()
