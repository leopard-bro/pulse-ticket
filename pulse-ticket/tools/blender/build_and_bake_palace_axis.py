"""
PulseTicket Commercial Web3D Pipeline: Forbidden City Imperial Axis + Cycles Sun/Sky GI Baking
==============================================================================================
Builds the architectural marble & masonry foundation of Beijing's Forbidden City Central Axis
aligned 1:1 with ForbiddenCityScene.ts:
  - 3-tier I-shaped Hanbaiyu white marble Sumi-za terrace (须弥座束腰叠涩线脚) + 螭首 waterspouts + balustrades
  - Grand Southern Triple Staircase + Northern Staircase + 3D carved Danbi Dragon-Cloud Imperial Slabs
  - Taihe Gate Marble Terrace + Carved Sumi-za Bronze Lion Pedestals
  - Five Arched White Marble Golden Water Bridges & River Embankments
  - Meridian Gate Crimson Bastion with 3 Beveled Walk-Through Gate Portals
  - Taihe Square Imperial Paving & Raised Marble Avenue

Uses temporary exact-footprint hall occluders during Cycles Nishita Sun & Sky GI baking so authentic
golden-hour multi-bounce light, crisp hall cast shadows, and sky-blue corner AO bake cleanly into:
  - frontend/public/models/baked/palace-axis.glb          (dual-UV Draco GLB)
  - frontend/public/models/baked/palace-axis-lightmap.webp (2048x2048 Cycles GI Lightmap)
"""

import json
import math
import os
import struct
import time
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BAKED_OUT_DIR = os.path.join(PROJECT_ROOT, "frontend", "public", "models", "baked")
os.makedirs(BAKED_OUT_DIR, exist_ok=True)

BLEND_OUT = os.path.join(SCRIPT_DIR, "palace_axis.blend")
PREVIEW_OUT = os.path.join(SCRIPT_DIR, "palace_axis_cycles_preview.png")
GLB_OUT = os.path.join(BAKED_OUT_DIR, "palace-axis.glb")
LIGHTMAP_WEBP = os.path.join(BAKED_OUT_DIR, "palace-axis-lightmap.webp")
LIGHTMAP_REF_PNG = os.path.join(SCRIPT_DIR, "palace_axis_lightmap_preview.png")

LIGHTMAP_RES = 2048
BAKE_SAMPLES = 192


def to_b(tx: float, ty: float, tz: float) -> Vector:
    """Three.js (X, Y-up, Z) -> Blender (X, -Z, Y-up)."""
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
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 4.0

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
    print(f"[Cycles Palace Axis] Backend: {selected}", flush=True)

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0


def make_mat(name: str, color, roughness=0.72, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def create_materials():
    return {
        "courtyard": make_mat("Mat_PalaceCourtyard", (0.58, 0.54, 0.48), 0.85, 0.02),
        "path": make_mat("Mat_ImperialPath", (0.76, 0.72, 0.65), 0.65, 0.03),
        "marble": make_mat("Mat_HanbaiyuMarble", (0.84, 0.80, 0.74), 0.55, 0.03),
        "carved": make_mat("Mat_HanbaiyuCarved", (0.88, 0.85, 0.79), 0.48, 0.04),
        "bastion": make_mat("Mat_CrimsonBastion", (0.52, 0.14, 0.10), 0.82, 0.02),
        # Proxy-only warm materials so red palace halls & gold roofs cast realistic warm GI bounce!
        "proxy_wall": make_mat("Proxy_PalaceRed", (0.58, 0.14, 0.10), 0.80, 0.0),
        "proxy_roof": make_mat("Proxy_GlazedGold", (0.84, 0.62, 0.14), 0.35, 0.1),
    }


def add_box(col, name, w, h, d, tx, ty, tz, mat, bevel=0.04, segs=1, rot_x_deg=0.0, rot_y_deg=0.0):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if bevel > 0.002:
        bw = min(bevel, min(w, h, d) * 0.22)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bw, segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = to_b(tx, ty, tz)
    # Three.js rotX -> Blender rotX; Three.js rotY -> Blender rotZ
    obj.rotation_euler = (math.radians(rot_x_deg), 0.0, math.radians(rot_y_deg))
    obj.data.materials.append(mat)
    return obj


def add_sumiza_tier(col, prefix, tx, y_bottom, tz, w, d, h, mat_body, mat_trim):
    """Builds an authentic imperial Hanbaiyu marble Sumi-za terrace tier (须弥座叠涩束腰)
    with wider base plinth, recessed beveled waist, and projecting upper cornice lip."""
    # Lower base footing (下枋)
    add_box(col, f"{prefix}_Foot", w + 0.36, h * 0.24, d + 0.36, tx, y_bottom + h * 0.12, tz, mat_body, 0.03)
    # Recessed carved waist (束腰)
    add_box(col, f"{prefix}_Waist", w - 0.18, h * 0.52, d - 0.18, tx, y_bottom + h * 0.50, tz, mat_body, 0.03)
    # Projecting upper lotus deck lip (上枋)
    add_box(col, f"{prefix}_Lip", w + 0.28, h * 0.24, d + 0.28, tx, y_bottom + h * 0.88, tz, mat_trim, 0.035)


def add_balustrade_row(col, prefix, x1, z1, x2, z2, base_y, mat_rail, mat_post, step=3.6, waterspouts=False):
    dx = x2 - x1
    dz = z2 - z1
    length = math.hypot(dx, dz)
    if length < 0.6:
        return
    ang_deg = math.degrees(math.atan2(dx, dz))
    mx, mz = (x1 + x2) * 0.5, (z1 + z2) * 0.5

    # Carved marble balustrade panel + raised top handrail
    add_box(col, f"{prefix}_Panel", 0.26, 0.82, length, mx, base_y + 0.41, mz, mat_rail, 0.02, rot_y_deg=ang_deg)
    add_box(col, f"{prefix}_Handrail", 0.36, 0.14, length, mx, base_y + 0.86, mz, mat_post, 0.025, rot_y_deg=ang_deg)

    # Carved Wangzhu posts (望柱) + optional projecting Chi-shou dragon waterspouts (螭首)
    count = max(2, int(length / step) + 1)
    # Outward normal perpendicular to segment
    nx, nz = dz / length, -dx / length
    for i in range(count):
        t = i / (count - 1)
        px = x1 + dx * t
        pz = z1 + dz * t
        add_box(col, f"{prefix}_Post_{i}", 0.42, 1.24, 0.42, px, base_y + 0.62, pz, mat_post, 0.035)
        add_box(col, f"{prefix}_Cap_{i}", 0.34, 0.24, 0.34, px, base_y + 1.34, pz, mat_post, 0.06)
        if waterspouts and 0 < i < count - 1:
            add_box(col, f"{prefix}_Spout_{i}", 0.22, 0.20, 0.88, px + nx * 0.35, base_y - 0.10, pz + nz * 0.35, mat_post, 0.03, rot_y_deg=ang_deg + 90)


def add_staircase(col, prefix, x, z_bot, z_top, y_bot, y_top, width, mat_step, mat_rail, mat_danbi, has_danbi=False):
    steps = max(6, round((y_top - y_bot) * 3.2))
    dz = (z_top - z_bot) / steps
    dy = (y_top - y_bot) / steps
    for i in range(steps):
        sh = dy * (i + 1)
        sz = z_bot + dz * (i + 0.5)
        add_box(col, f"{prefix}_Step_{i}", width, sh, abs(dz) + 0.06, x, y_bot + sh * 0.5, sz, mat_step, 0.02)

    length = math.hypot(z_top - z_bot, y_top - y_bot)
    slope_deg = math.degrees(math.atan2(y_top - y_bot, abs(z_top - z_bot)))
    dir_sign = 1.0 if z_top < z_bot else -1.0
    for side in (-1, 1):
        add_box(
            col,
            f"{prefix}_Cheek_{side}",
            0.52,
            0.98,
            length,
            x + side * (width * 0.5 + 0.26),
            (y_bot + y_top) * 0.5 + 0.36,
            (z_bot + z_top) * 0.5,
            mat_rail,
            0.03,
            rot_x_deg=dir_sign * slope_deg,
        )

    if has_danbi:
        # Raised beveled imperial dragon-cloud relief slab (丹陛大石雕御路) + inner side borders
        add_box(
            col,
            f"{prefix}_DanbiSlab",
            3.8,
            0.34,
            length + 0.15,
            x,
            (y_bot + y_top) * 0.5 + 0.20,
            (z_bot + z_top) * 0.5,
            mat_danbi,
            0.03,
            rot_x_deg=dir_sign * slope_deg,
        )
        for side in (-1, 1):
            add_box(
                col,
                f"{prefix}_DanbiBorder_{side}",
                0.38,
                0.68,
                length + 0.10,
                x + side * 2.1,
                (y_bot + y_top) * 0.5 + 0.28,
                (z_bot + z_top) * 0.5,
                mat_rail,
                0.03,
                rot_x_deg=dir_sign * slope_deg,
            )


def build_palace_axis(mats):
    arch_col = bpy.data.collections.new("PalaceBakedAxis")
    bpy.context.scene.collection.children.link(arch_col)

    occ_col = bpy.data.collections.new("TempHallOccluders")
    bpy.context.scene.collection.children.link(occ_col)

    # ===== 1. Taihe Square Imperial Paving Ground & Raised Central Marble Avenue (御道) =====
    add_box(arch_col, "CourtyardGround", 176.0, 0.20, 232.0, 0, -0.10, -13.0, mats["courtyard"], bevel=0.0)
    add_box(arch_col, "ImperialAvenue", 7.8, 0.10, 178.0, 0, 0.05, 15.0, mats["path"], bevel=0.02)

    # ===== 2. Three-Tier I-Shaped White Hanbaiyu Sumi-za Marble Terrace (工字形三层须弥座台基) =====
    def add_three_tier_sumiza(prefix, tx, tz, top_w, top_d):
        add_sumiza_tier(arch_col, f"{prefix}_T1", tx, 0.0, tz, top_w + 8.0, top_d + 8.0, 1.8, mats["marble"], mats["carved"])
        add_sumiza_tier(arch_col, f"{prefix}_T2", tx, 1.8, tz, top_w + 4.0, top_d + 4.0, 1.8, mats["marble"], mats["carved"])
        add_sumiza_tier(arch_col, f"{prefix}_T3", tx, 3.6, tz, top_w, top_d, 1.8, mats["marble"], mats["carved"])

    add_three_tier_sumiza("TaiheTerrace", 0, -45.0, 54.0, 28.0)
    add_three_tier_sumiza("ZhongheTerrace", 0, -72.0, 32.0, 28.0)
    add_three_tier_sumiza("BaoheTerrace", 0, -97.0, 46.0, 24.0)

    # Top Tier Balustrades & Dragon Waterspouts (y = 5.4m)
    add_balustrade_row(arch_col, "Bal_TH_S_W", -27.0, -31.1, -11.2, -31.1, 5.4, mats["marble"], mats["carved"], 3.4, True)
    add_balustrade_row(arch_col, "Bal_TH_S_E", 11.2, -31.1, 27.0, -31.1, 5.4, mats["marble"], mats["carved"], 3.4, True)
    add_balustrade_row(arch_col, "Bal_TH_W", -26.8, -31.1, -26.8, -58.8, 5.4, mats["marble"], mats["carved"], 3.6, True)
    add_balustrade_row(arch_col, "Bal_TH_E", 26.8, -31.1, 26.8, -58.8, 5.4, mats["marble"], mats["carved"], 3.6, True)
    add_balustrade_row(arch_col, "Bal_ZH_W", -15.8, -58.8, -15.8, -85.0, 5.4, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_ZH_E", 15.8, -58.8, 15.8, -85.0, 5.4, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_BH_W", -22.8, -85.0, -22.8, -108.8, 5.4, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_BH_E", 22.8, -85.0, 22.8, -108.8, 5.4, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_BH_N_W", -22.8, -108.8, -8.2, -108.8, 5.4, mats["marble"], mats["carved"], 3.4)
    add_balustrade_row(arch_col, "Bal_BH_N_E", 8.2, -108.8, 22.8, -108.8, 5.4, mats["marble"], mats["carved"], 3.4)

    # Lower Tier Southern Facade Balustrades (Tier 1 & Tier 2)
    add_balustrade_row(arch_col, "Bal_T1_S_W", -31.0, -27.2, -11.5, -27.2, 1.8, mats["marble"], mats["carved"], 3.8, True)
    add_balustrade_row(arch_col, "Bal_T1_S_E", 11.5, -27.2, 31.0, -27.2, 1.8, mats["marble"], mats["carved"], 3.8, True)
    add_balustrade_row(arch_col, "Bal_T2_S_W", -29.0, -29.2, -11.5, -29.2, 3.6, mats["marble"], mats["carved"], 3.8, True)
    add_balustrade_row(arch_col, "Bal_T2_S_E", 11.5, -29.2, 29.0, -29.2, 3.6, mats["marble"], mats["carved"], 3.8, True)

    # Grand Southern Triple Staircase & Northern Staircase with 3D Danbi Dragon Slabs
    add_staircase(arch_col, "GrandSouthStair", 0, -21.0, -31.0, 0.0, 5.4, 21.6, mats["marble"], mats["carved"], mats["path"], True)
    add_staircase(arch_col, "GrandNorthStair", 0, -117.5, -109.0, 0.0, 5.4, 15.6, mats["marble"], mats["carved"], mats["path"], True)

    # ===== 3. Taihe Gate Single-Tier Marble Sumi-za Terrace & Lion Pedestals (z = +22) =====
    add_sumiza_tier(arch_col, "TaiheGateTerrace", 0, 0.0, 22.0, 48.0, 16.0, 1.8, mats["marble"], mats["carved"])
    add_balustrade_row(arch_col, "Bal_TG_S_W", -24.0, 30.0, -6.5, 30.0, 1.8, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_TG_S_E", 6.5, 30.0, 24.0, 30.0, 1.8, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_TG_N_W", -24.0, 14.0, -6.5, 14.0, 1.8, mats["marble"], mats["carved"], 3.6)
    add_balustrade_row(arch_col, "Bal_TG_N_E", 6.5, 14.0, 24.0, 14.0, 1.8, mats["marble"], mats["carved"], 3.6)
    add_staircase(arch_col, "TaiheGateStairS", 0, 33.8, 30.0, 0.0, 1.8, 12.2, mats["marble"], mats["carved"], mats["path"], True)
    add_staircase(arch_col, "TaiheGateStairN", 0, 10.2, 14.0, 0.0, 1.8, 12.2, mats["marble"], mats["carved"], mats["path"], True)

    # Sculpted Sumi-za Marble Pedestals for the East & West Guardian Bronze Lions (x = +-11.5, z = +32.5)
    for side in (-1, 1):
        add_sumiza_tier(arch_col, f"LionPedestal_{side}", side * 11.5, 0.0, 32.5, 2.35, 2.95, 1.6, mats["marble"], mats["carved"])

    # ===== 4. Five Arched White Marble Golden Water Bridges & River Embankments (z = +44) =====
    add_box(arch_col, "RiverBankS", 156.0, 0.45, 0.85, 0, 0.22, 48.8, mats["carved"], 0.03)
    add_box(arch_col, "RiverBankN", 156.0, 0.45, 0.85, 0, 0.22, 39.2, mats["carved"], 0.03)

    river_gaps = [(-76.0, -27.3), (-22.7, -15.5), (-10.5, -3.8), (3.8, 10.5), (15.5, 22.7), (27.3, 76.0)]
    for idx, (gx1, gx2) in enumerate(river_gaps):
        add_balustrade_row(arch_col, f"RivBalS_{idx}", gx1, 48.8, gx2, 48.8, 0.22, mats["marble"], mats["carved"], 3.8)
        add_balustrade_row(arch_col, f"RivBalN_{idx}", gx1, 39.2, gx2, 39.2, 0.22, mats["marble"], mats["carved"], 3.8)

    bridge_xs = [-25.0, -13.0, 0.0, 13.0, 25.0]
    bridge_ws = [4.2, 4.6, 7.0, 4.6, 4.2]
    for bidx, (bx, bw) in enumerate(zip(bridge_xs, bridge_ws)):
        segs = 12
        span = 10.8
        for s in range(segs):
            t = (s + 0.5) / segs
            bz = 49.4 - t * span
            arch_h = math.sin(t * math.pi) * 1.35
            add_box(arch_col, f"Bridge_{bidx}_S{s}", bw, 0.45 + arch_h * 0.25, span / segs + 0.14, bx, arch_h + 0.12, bz, mats["carved"], 0.025)
        for side in (-1, 1):
            for s in range(7):
                t = s / 6.0
                bz = 49.2 - t * 10.4
                arch_h = math.sin(t * math.pi) * 1.35
                add_box(arch_col, f"BridgePost_{bidx}_{side}_{s}", 0.36, 1.18, 0.36, bx + side * (bw * 0.5 - 0.16), arch_h + 0.66, bz, mats["carved"], 0.025)

    # ===== 5. Meridian Gate Crimson Bastion with 3 Beveled Walk-Through Portals (z = +72) =====
    bast_h, bast_d = 8.8, 14.0
    add_box(arch_col, "MeridianPierCL", 6.1, bast_h, bast_d, -6.45, bast_h * 0.5, 72.0, mats["bastion"], 0.08)
    add_box(arch_col, "MeridianPierCR", 6.1, bast_h, bast_d, 6.45, bast_h * 0.5, 72.0, mats["bastion"], 0.08)
    add_box(arch_col, "MeridianWingBaseW", 22.5, bast_h, bast_d, -24.75, bast_h * 0.5, 72.0, mats["bastion"], 0.08)
    add_box(arch_col, "MeridianWingBaseE", 22.5, bast_h, bast_d, 24.75, bast_h * 0.5, 72.0, mats["bastion"], 0.08)
    add_box(arch_col, "MeridianLintel", 72.0, 2.8, bast_d, 0, bast_h - 1.4, 72.0, mats["bastion"], 0.06)
    add_box(arch_col, "MeridianParapet", 72.6, 0.62, bast_d + 0.5, 0, bast_h + 0.28, 72.0, mats["carved"], 0.04)
    add_box(arch_col, "MeridianFwdWingW", 11.0, bast_h, 26.0, -34.5, bast_h * 0.5, 85.0, mats["bastion"], 0.08)
    add_box(arch_col, "MeridianFwdWingE", 11.0, bast_h, 26.0, 34.5, bast_h * 0.5, 85.0, mats["bastion"], 0.08)

    # ===== 6. Temporary Palace Hall Occluders (Bake crisp architectural shadows & warm red/gold GI bounce!) =====
    # Taihe Hall, Zhonghe Hall, Baohe Hall, Taihe Gate, Meridian Hall, East & West Galleries
    add_box(occ_col, "Occ_TaiheHallBody", 44.0, 11.0, 21.0, 0, 5.4 + 5.5, -46.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_TaiheHallRoof", 50.0, 8.5, 27.0, 0, 5.4 + 15.0, -46.0, mats["proxy_roof"], 0.0)

    add_box(occ_col, "Occ_ZhongheHall", 16.5, 13.0, 16.5, 0, 5.4 + 6.5, -74.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_BaoheHallBody", 34.0, 9.0, 16.5, 0, 5.4 + 4.5, -98.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_BaoheHallRoof", 39.0, 6.5, 21.0, 0, 5.4 + 12.2, -98.0, mats["proxy_roof"], 0.0)

    add_box(occ_col, "Occ_TaiheGateBody", 38.0, 8.0, 13.5, 0, 1.8 + 4.0, 22.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_TaiheGateRoof", 43.0, 6.0, 18.0, 0, 1.8 + 11.0, 22.0, mats["proxy_roof"], 0.0)

    add_box(occ_col, "Occ_MeridianMainHall", 34.0, 10.5, 12.0, 0, 9.2 + 5.2, 72.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_EastGallery", 11.0, 9.0, 86.0, 58.0, 4.5, -24.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_WestGallery", 11.0, 9.0, 86.0, -58.0, 4.5, -24.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_EastWall", 3.5, 9.5, 226.0, 84.0, 4.75, -13.0, mats["proxy_wall"], 0.0)
    add_box(occ_col, "Occ_WestWall", 3.5, 9.5, 226.0, -84.0, 4.75, -13.0, mats["proxy_wall"], 0.0)

    # ===== 7. Physical Outdoor Imperial Sunlight + Sky GI World Setup =====
    world = bpy.data.worlds.new("ForbiddenCitySkyWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()

    out = wnt.nodes.new("ShaderNodeOutputWorld")
    bg = wnt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.34, 0.52, 0.82, 1.0)  # Clear Beijing azure sky fill for blue-tinted AO shadows!
    bg.inputs["Strength"].default_value = 0.62
    wnt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm Imperial Afternoon Sun casting crisp architectural shadows across the 3-tier marble terrace!
    sun_data = bpy.data.lights.new("ImperialSun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.90, 0.74)
    sun_data.angle = math.radians(2.8)  # Subtle soft solar penumbra
    sun_obj = bpy.data.objects.new("ImperialSun", sun_data)
    bpy.context.scene.collection.objects.link(sun_obj)
    sun_obj.location = to_b(95, 72, 65)
    aim = to_b(0, 0, -20) - sun_obj.location
    sun_obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()

    return arch_col, occ_col


def join_and_unwrap_dual_uvs(arch_col):
    objs = [o for o in arch_col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()

    axis = bpy.context.view_layer.objects.active
    axis.name = "ForbiddenCityBakedAxis"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh = axis.data
    bm_clean = bmesh.new()
    bm_clean.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm_clean, verts=bm_clean.verts, dist=0.001)
    bmesh.ops.dissolve_degenerate(bm_clean, edges=bm_clean.edges, dist=0.001)
    bm_clean.to_mesh(mesh)
    bm_clean.free()

    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.new(name="LightMap")

    # 1. Pack non-overlapping UV2 (`LightMap`, index 1) FIRST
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

    # 2. Write exact world-scale box projection onto UV1 (`UVMap`, index 0, 1 tile = 4m)
    mesh = axis.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv1_layer = bm.loops.layers.uv["UVMap"]
    tile_scale = 0.25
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

    mesh = axis.data
    uv2 = mesh.uv_layers["LightMap"]
    uv2_area = sum(
        (max(uv2.data[l].uv.x for l in p.loop_indices) - min(uv2.data[l].uv.x for l in p.loop_indices))
        * (max(uv2.data[l].uv.y for l in p.loop_indices) - min(uv2.data[l].uv.y for l in p.loop_indices))
        for p in mesh.polygons
    )
    print(f"[Palace Axis UV2] Faces={len(mesh.polygons)}, non-overlapping bbox sum={uv2_area:.4f}", flush=True)
    if uv2_area > 1.2 or uv2_area < 0.05:
        raise RuntimeError(f"Unexpected Palace Axis UV2 area sum: {uv2_area}")

    return axis


def bake_cycles_lightmap(axis):
    lm_img = bpy.data.images.new("PalaceAxisLightmap", width=LIGHTMAP_RES, height=LIGHTMAP_RES, alpha=False, float_buffer=True)
    lm_img.colorspace_settings.name = "sRGB"

    bake_nodes = []
    for mat in axis.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        for n in nt.nodes:
            n.select = False
        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.uv_map = "LightMap"
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = lm_img
        tex_node.select = True
        nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])
        nt.nodes.active = tex_node
        bake_nodes.append((nt, [uv_node, tex_node]))

    axis.data.uv_layers.active_index = 1
    axis.data.uv_layers["LightMap"].active_render = True
    axis.data.uv_layers["UVMap"].active_render = False

    bpy.ops.object.select_all(action="DESELECT")
    axis.select_set(True)
    bpy.context.view_layer.objects.active = axis

    scene = bpy.context.scene
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    t0 = time.time()
    print(f"[Cycles Palace Bake] Baking {LIGHTMAP_RES}x{LIGHTMAP_RES} Sun+Sky GI on UV2 ({BAKE_SAMPLES} samples)...", flush=True)
    bpy.ops.object.bake(type="DIFFUSE")
    print(f"[Cycles Palace Bake] Completed in {time.time() - t0:.2f}s!", flush=True)

    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 90
    lm_img.save_render(LIGHTMAP_WEBP)
    print(f"[Cycles Palace Bake] Saved WebP -> {LIGHTMAP_WEBP} ({os.path.getsize(LIGHTMAP_WEBP) / 1024:.1f} KB)", flush=True)

    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    lm_img.save_render(LIGHTMAP_REF_PNG)

    for nt, nodes in bake_nodes:
        for node in nodes:
            nt.nodes.remove(node)

    axis.data.uv_layers.active_index = 0
    axis.data.uv_layers["UVMap"].active_render = True
    axis.data.uv_layers["LightMap"].active_render = False


def render_preview():
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("PalacePreviewCam")
    cam_data.lens = 28.0
    cam_obj = bpy.data.objects.new("PalacePreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = to_b(28, 22, 4)
    aim = to_b(0, 6, -42) - cam_obj.location
    cam_obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    scene.view_settings.view_transform = "AgX"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.cycles.samples = 40
    scene.render.filepath = PREVIEW_OUT
    bpy.ops.render.render(write_still=True)
    print(f"[Palace Preview] Rendered -> {PREVIEW_OUT}", flush=True)


def export_dual_uv_glb(axis, occ_col):
    for obj in list(occ_col.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(occ_col)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)

    bpy.ops.object.select_all(action="DESELECT")
    axis.select_set(True)
    bpy.context.view_layer.objects.active = axis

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
    )
    print(f"[Palace Axis GLB] Exported -> {GLB_OUT} ({os.path.getsize(GLB_OUT) / 1024:.1f} KB)", flush=True)

    with open(GLB_OUT, "rb") as f:
        _, _, _ = struct.unpack("<III", f.read(12))
        chunk_len, _ = struct.unpack("<II", f.read(8))
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))
    attrs = set()
    for p in gltf_json["meshes"][0]["primitives"]:
        attrs.update(p["attributes"].keys())
    print(f"[Palace Axis Verify] Primitives={len(gltf_json['meshes'][0]['primitives'])}, attrs={sorted(attrs)}", flush=True)
    if "TEXCOORD_0" not in attrs or "TEXCOORD_1" not in attrs:
        raise RuntimeError(f"Missing dual UVs in palace-axis.glb: {sorted(attrs)}")


def main():
    clear_scene()
    configure_cycles_gpu()
    mats = create_materials()
    arch_col, occ_col = build_palace_axis(mats)
    axis = join_and_unwrap_dual_uvs(arch_col)
    bake_cycles_lightmap(axis)
    render_preview()
    export_dual_uv_glb(axis, occ_col)
    print("[DONE] Forbidden City Imperial Axis Cycles GI Lightmap pipeline completed!", flush=True)


if __name__ == "__main__":
    main()
