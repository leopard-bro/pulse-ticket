"""
PulseTicket Museum Asset Pipeline: 5 High-Detail Forbidden City Imperial GLB Landmarks & Lions
==============================================================================================
Builds & Cycles-bakes all 5 Forbidden City `.glb` slots in Blender 5.3 + RTX OptiX:
  1. frontend/public/models/palace/taihe-hall.glb        (太和殿 — 重檐庑殿顶 + 立体斗拱 + 鸱吻走兽 + 3D 楷体御匾)
  2. frontend/public/models/palace/zhonghe-hall.glb      (中和殿 — 四角攒尖顶 + 鎏金宝顶 + 立体斗拱)
  3. frontend/public/models/palace/baohe-hall.glb        (保和殿 — 重檐歇山顶 + 山花博风板悬鱼 + 立体斗拱)
  4. frontend/public/models/palace/bronze-lion-east.glb  (太和门东铜狮 — 雄狮右爪踏绣球，Cycles AO 鎏金铜锈烘焙)
  5. frontend/public/models/palace/bronze-lion-west.glb  (太和门西铜狮 — 雌狮左爪戏幼狮，Cycles AO 鎏金铜锈烘焙)

Also renders a Cycles studio showcase (`tools/blender/palace_landmarks_preview.png`) and saves an
editable `.blend` (`tools/blender/palace_landmarks.blend`).
"""

import math
import os
import time
import numpy as np
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "frontend", "public", "models", "palace")
os.makedirs(OUT_DIR, exist_ok=True)

BLEND_OUT = os.path.join(SCRIPT_DIR, "palace_landmarks.blend")
SHOWCASE_OUT = os.path.join(SCRIPT_DIR, "palace_landmarks_preview.png")

FONT_PATH = r"C:\Windows\Fonts\STKAITI.TTF"
LION_TEX_RES = 1024
LION_BAKE_SAMPLES = 36


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_cycles_gpu():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = LION_BAKE_SAMPLES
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
    print(f"[Cycles Palace Landmarks] Backend: {selected}", flush=True)


def shade_smooth(obj):
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True


# ======================================================================================
# FAST NUMPY PROCEDURAL ARCHITECTURAL PBR TEXTURES (Packed cleanly into glTF WebP!)
# ======================================================================================

def np_to_blender_image(name: str, rgba: np.ndarray, is_color: bool = True):
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    img.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
    # Flip vertically because Blender image pixels start bottom-left
    flat = np.ascontiguousarray(rgba[::-1, :, :], dtype=np.float32).ravel()
    img.pixels.foreach_set(flat)
    img.pack()
    return img


def height_to_normal_rgba(height: np.ndarray, strength: float = 2.8) -> np.ndarray:
    """Seamless wrapping Sobel height-to-tangent-normal converter in vectorized numpy."""
    gx = (
        np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
        + 0.5 * (np.roll(np.roll(height, -1, axis=1), -1, axis=0) - np.roll(np.roll(height, 1, axis=1), -1, axis=0))
        + 0.5 * (np.roll(np.roll(height, -1, axis=1), 1, axis=0) - np.roll(np.roll(height, 1, axis=1), 1, axis=0))
    )
    gy = (
        np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
        + 0.5 * (np.roll(np.roll(height, -1, axis=0), -1, axis=1) - np.roll(np.roll(height, 1, axis=0), -1, axis=1))
        + 0.5 * (np.roll(np.roll(height, -1, axis=0), 1, axis=1) - np.roll(np.roll(height, 1, axis=0), 1, axis=1))
    )
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    out = np.ones((*height.shape, 4), dtype=np.float32)
    out[..., 0] = nx * inv * 0.5 + 0.5
    out[..., 1] = ny * inv * 0.5 + 0.5
    out[..., 2] = nz * inv * 0.5 + 0.5
    return out


def make_glazed_tile_material():
    """Imperial Yellow Glazed Ceramic Roof Tiles (黄色琉璃筒瓦 — 512px 真实筒瓦法线 + 釉面高光)."""
    S = 512
    u = np.linspace(0, 1, S, endpoint=False)
    v = np.linspace(0, 1, S, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    # 12 cylindrical bamboo tile ribs across X, 12 overlapping horizontal drip seams across Y
    rib = np.abs(np.sin(uu * math.pi * 12.0)) ** 0.72
    lap = (vv * 12.0) % 1.0
    seam = np.clip((lap - 0.06) / 0.08, 0.0, 1.0)
    height = rib * 0.85 + lap * 0.18 - (1.0 - seam) * 0.25

    # Rich imperial yellow glaze color gradient
    col = np.ones((S, S, 4), dtype=np.float32)
    col[..., 0] = np.clip(0.42 + rib * 0.52 - (1.0 - seam) * 0.22, 0.0, 1.0)
    col[..., 1] = np.clip(0.24 + rib * 0.48 - (1.0 - seam) * 0.18, 0.0, 1.0)
    col[..., 2] = np.clip(0.03 + (rib ** 2) * 0.16, 0.0, 1.0)

    # Glossy ceramic ridge crown (0.18 roughness), dusty matte grooves (0.62)
    rough = np.ones((S, S, 4), dtype=np.float32)
    r_val = np.clip(0.62 - rib * 0.44 + (1.0 - seam) * 0.18, 0.15, 0.85)
    rough[..., 0] = r_val
    rough[..., 1] = r_val
    rough[..., 2] = r_val

    norm = height_to_normal_rgba(height, strength=3.4)

    img_c = np_to_blender_image("PalaceRoof_Col", col, True)
    img_r = np_to_blender_image("PalaceRoof_Rough", rough, False)
    img_n = np_to_blender_image("PalaceRoof_Norm", norm, False)

    return build_textured_bsdf("Mat_GlazedRoof", img_c, img_r, img_n, metallic=0.14, norm_strength=1.1)


def make_hexi_frieze_material():
    """Qing Imperial Hexi Blue-Green-Gold Architectural Painting (青绿金龙和玺彩画额枋)."""
    S = 512
    H = 128
    u = np.linspace(0, 1, S, endpoint=False)
    v = np.linspace(0, 1, H, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    col = np.ones((H, S, 4), dtype=np.float32)
    # Upper lapis blue beam (vv < 0.55) + lower malachite green dougong band
    upper = vv < 0.55
    col[..., 0] = np.where(upper, 0.08, 0.09)
    col[..., 1] = np.where(upper, 0.22, 0.36)
    col[..., 2] = np.where(upper, 0.38, 0.29)

    # Gold horizontal molding stripes + repeating golden dragon-lotus medallions
    gold_stripe = (vv < 0.08) | ((vv > 0.50) & (vv < 0.58)) | (vv > 0.92)
    cell_u = (uu * 8.0) % 1.0
    medallion_dist = np.sqrt(((cell_u - 0.5) * 1.4) ** 2 + ((vv - 0.29) * 3.8) ** 2)
    gold_ring = (medallion_dist > 0.24) & (medallion_dist < 0.36)
    crimson_core = medallion_dist <= 0.24
    # Lower bracket accent blocks
    gold_bracket = (vv > 0.64) & (vv < 0.88) & ((cell_u < 0.22) | (cell_u > 0.78))
    red_bracket = (vv > 0.66) & (vv < 0.88) & (cell_u > 0.36) & (cell_u < 0.64)

    is_gold = gold_stripe | gold_ring | gold_bracket
    is_red = crimson_core | red_bracket

    col[..., 0] = np.where(is_gold, 0.92, np.where(is_red, 0.78, col[..., 0]))
    col[..., 1] = np.where(is_gold, 0.74, np.where(is_red, 0.20, col[..., 1]))
    col[..., 2] = np.where(is_gold, 0.26, np.where(is_red, 0.16, col[..., 2]))

    height = np.where(is_gold, 0.85, np.where(is_red, 0.65, 0.35)).astype(np.float32)
    rough = np.ones((H, S, 4), dtype=np.float32)
    r_val = np.where(is_gold, 0.24, 0.58).astype(np.float32)
    rough[..., 0] = r_val
    rough[..., 1] = r_val
    rough[..., 2] = r_val
    norm = height_to_normal_rgba(height, strength=2.2)

    img_c = np_to_blender_image("PalaceHexi_Col", col, True)
    img_r = np_to_blender_image("PalaceHexi_Rough", rough, False)
    img_n = np_to_blender_image("PalaceHexi_Norm", norm, False)

    return build_textured_bsdf("Mat_HexiFrieze", img_c, img_r, img_n, metallic=0.22, norm_strength=0.9)


def make_lattice_door_material():
    """Imperial Vermilion Lattice Partition Doors (朱漆菱花隔扇门)."""
    W, H = 256, 512
    u = np.linspace(0, 1, W, endpoint=False)
    v = np.linspace(0, 1, H, endpoint=False)
    uu, vv = np.meshgrid(u, v)

    col = np.ones((H, W, 4), dtype=np.float32)
    # Vermilion wooden frame base
    col[..., 0] = 0.48
    col[..., 1] = 0.10
    col[..., 2] = 0.08

    # Upper warm Xuan-paper lattice pane (vv in 0.08..0.64)
    in_pane = (uu > 0.11) & (uu < 0.89) & (vv > 0.08) & (vv < 0.64)
    bar_x = ((uu * 5.0) % 1.0) < 0.12
    bar_y = ((vv * 10.0) % 1.0) < 0.10
    is_paper = in_pane & ~(bar_x | bar_y)
    # Gilded frame molding around pane & lower kick panel
    gold_border = (
        ((np.abs(uu - 0.10) < 0.025) | (np.abs(uu - 0.90) < 0.025)) & (vv > 0.06) & (vv < 0.92)
    ) | (
        ((np.abs(vv - 0.07) < 0.015) | (np.abs(vv - 0.65) < 0.015) | (np.abs(vv - 0.92) < 0.015)) & (uu > 0.09) & (uu < 0.91)
    )

    col[..., 0] = np.where(is_paper, 0.84, np.where(gold_border, 0.88, col[..., 0]))
    col[..., 1] = np.where(is_paper, 0.72, np.where(gold_border, 0.68, col[..., 1]))
    col[..., 2] = np.where(is_paper, 0.48, np.where(gold_border, 0.24, col[..., 2]))

    height = np.where(is_paper, 0.25, np.where(gold_border, 0.92, 0.72)).astype(np.float32)
    rough = np.ones((H, W, 4), dtype=np.float32)
    r_val = np.where(is_paper, 0.82, np.where(gold_border, 0.24, 0.42)).astype(np.float32)
    rough[..., 0] = r_val
    rough[..., 1] = r_val
    rough[..., 2] = r_val
    norm = height_to_normal_rgba(height, strength=2.4)

    img_c = np_to_blender_image("PalaceDoor_Col", col, True)
    img_r = np_to_blender_image("PalaceDoor_Rough", rough, False)
    img_n = np_to_blender_image("PalaceDoor_Norm", norm, False)

    return build_textured_bsdf("Mat_LatticeDoor", img_c, img_r, img_n, metallic=0.08, norm_strength=0.95)


def build_textured_bsdf(name, img_col, img_rough, img_norm, metallic=0.05, norm_strength=0.9):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic

    nc = nt.nodes.new("ShaderNodeTexImage")
    nc.image = img_col
    nr = nt.nodes.new("ShaderNodeTexImage")
    nr.image = img_rough
    nn = nt.nodes.new("ShaderNodeTexImage")
    nn.image = img_norm
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = norm_strength

    nt.links.new(nc.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(nr.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(nn.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_simple_pbr(name, color, roughness=0.45, metallic=0.05, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if coat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
    return mat


# ======================================================================================
# PRIMITIVE SCULPT HELPERS (In Blender Z-up; Front faces -Y -> glTF +Z!)
# ======================================================================================

def add_box(col, name, size_xyz, loc=(0, 0, 0), rot_deg=(0, 0, 0), bevel=0.03, segs=1, mat=None, uv_tile=0.25):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    if bevel > 0.002:
        bw = min(bevel, min(size_xyz) * 0.22)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bw, segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
    # World-scale box UV projection directly on mesh
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        ax, ay, az = abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                l[uv_layer].uv = (co.x * uv_tile, co.y * uv_tile)
            elif ax >= ay and ax >= az:
                l[uv_layer].uv = (co.y * uv_tile, co.z * uv_tile)
            else:
                l[uv_layer].uv = (co.x * uv_tile, co.z * uv_tile)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_lathe(col, name, prof_rz, segs=24, loc=(0, 0, 0), rot_deg=(0, 0, 0), mat=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    rings = []
    for r, z in prof_rz:
        ring = [bm.verts.new((math.cos(2 * math.pi * s / segs) * r, math.sin(2 * math.pi * s / segs) * r, z)) for s in range(segs)]
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    if prof_rz[0][0] > 1e-4:
        c = bm.verts.new((0, 0, prof_rz[0][1]))
        for s in range(segs):
            bm.faces.new((rings[0][(s + 1) % segs], rings[0][s], c))
    if prof_rz[-1][0] > 1e-4:
        c = bm.verts.new((0, 0, prof_rz[-1][1]))
        for s in range(segs):
            bm.faces.new((rings[-1][s], rings[-1][(s + 1) % segs], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uv_layer].uv = (math.atan2(l.vert.co.y, l.vert.co.x) / (2 * math.pi) + 0.5, l.vert.co.z * 0.3)
    bm.to_mesh(mesh)
    bm.free()
    shade_smooth(obj)
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_tube(col, name, pts_r, bevel_res=5, res_u=14, mat=None):
    cdata = bpy.data.curves.new(name + "_C", "CURVE")
    cdata.dimensions = "3D"
    cdata.resolution_u = res_u
    cdata.bevel_depth = 1.0
    cdata.bevel_resolution = bevel_res
    cdata.use_fill_caps = True
    sp = cdata.splines.new("NURBS")
    sp.points.add(len(pts_r) - 1)
    for i, (x, y, z, r) in enumerate(pts_r):
        sp.points[i].co = (x, y, z, 1.0)
        sp.points[i].radius = r
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts_r))
    cobj = bpy.data.objects.new(name, cdata)
    col.objects.link(cobj)
    if mat:
        cobj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    cobj.select_set(True)
    bpy.context.view_layer.objects.active = cobj
    bpy.ops.object.convert(target="MESH")
    mobj = bpy.context.view_layer.objects.active
    shade_smooth(mobj)
    return mobj


def add_uv_sphere(col, name, radius, scale_xyz=(1, 1, 1), loc=(0, 0, 0), rot_deg=(0, 0, 0), segs=22, rings=14, mat=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale_xyz, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    shade_smooth(obj)
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if mat:
        obj.data.materials.append(mat)
    return obj


# ======================================================================================
# HIGH-DETAIL IMPERIAL PALACE ARCHITECTURAL BUILDERS (Curved Eaves, 3D Dougong, Chiwen!)
# ======================================================================================

def create_curved_chinese_roof(col, name, base_w, base_d, ridge_len, height, z_base, eave_lift, mat_roof, xieshan_gable=False):
    """Builds an authentic subdivided curved Chinese imperial roof (举折 + 飞檐翘角)
    using topologically welded vertex grids per slope so curved glazed tiles shade
    butter-smoothly under Noon and grazing Sunset light with crisp hip ridges."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    hw = base_w * 0.5
    hd = base_d * 0.5
    hr = max(0.15, min(ridge_len * 0.5, hw - 0.5))
    bands = 8
    segs_x = 12
    segs_y = 8
    u_w = base_w / 4.8
    u_d = base_d / 4.8
    v_max = max(1.4, math.hypot(hd, height) / 3.8)

    def ring_params(t):
        flare = (1.0 - t) ** 3.0
        if xieshan_gable and t > 0.45:
            x_out = hr + (1.0 - (t - 0.45) / 0.55) * 0.25
        else:
            x_out = (hw + flare * 0.55) * (1.0 - t) + hr * t
        y_out = (hd + flare * 0.55) * (1.0 - t)
        z_mid = z_base + height * (t ** 1.38)
        z_cor = z_mid + flare * eave_lift
        return x_out, y_out, z_mid, z_cor

    def build_welded_slope(rows_pts_uvs):
        """Creates a welded (R x C) quad surface with guaranteed consistent outward CCW winding."""
        vert_grid = [[bm.verts.new(pt) for pt, _ in row] for row in rows_pts_uvs]
        for r in range(len(rows_pts_uvs) - 1):
            for c in range(len(rows_pts_uvs[r]) - 1):
                v00 = vert_grid[r][c]
                v01 = vert_grid[r][c + 1]
                v11 = vert_grid[r + 1][c + 1]
                v10 = vert_grid[r + 1][c]
                f = bm.faces.new((v00, v01, v11, v10))
                f.smooth = True
                uvs = (
                    rows_pts_uvs[r][c][1],
                    rows_pts_uvs[r][c + 1][1],
                    rows_pts_uvs[r + 1][c + 1][1],
                    rows_pts_uvs[r + 1][c][1],
                )
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv

    # 1. Front (-Y) & Back (+Y) welded long slopes
    front_rows = []
    back_rows = []
    for b in range(bands + 1):
        t = b / bands
        xo, yo, zm, zc = ring_params(t)
        v = t * v_max
        f_row = []
        b_row = []
        for s in range(segs_x + 1):
            a_f = -1.0 + 2.0 * s / segs_x
            cf_f = abs(a_f) ** 2.4
            zf = zm + (zc - zm) * cf_f
            uf = (s / segs_x) * u_w
            f_row.append(((a_f * xo, -yo, zf), (uf, v)))

            a_b = 1.0 - 2.0 * s / segs_x
            cf_b = abs(a_b) ** 2.4
            zb = zm + (zc - zm) * cf_b
            b_row.append(((a_b * xo, yo, zb), (uf, v)))
        front_rows.append(f_row)
        back_rows.append(b_row)
    build_welded_slope(front_rows)
    build_welded_slope(back_rows)

    # 2. East (+X) & West (-X) welded side slopes (stopped cleanly at gable recess for Xieshan!)
    side_bands = int(round(bands * 0.45)) if xieshan_gable else bands
    side_bands = max(2, side_bands)
    right_rows = []
    left_rows = []
    for b in range(side_bands + 1):
        t = (b / side_bands) * (0.45 if xieshan_gable else 1.0)
        xo, yo, zm, zc = ring_params(t)
        v = t * v_max
        r_row = []
        l_row = []
        for s in range(segs_y + 1):
            c_r = -1.0 + 2.0 * s / segs_y
            cf_r = abs(c_r) ** 2.2
            zr = zm + (zc - zm) * cf_r
            us = (s / segs_y) * u_d
            r_row.append(((xo, c_r * yo, zr), (us, v)))

            c_l = 1.0 - 2.0 * s / segs_y
            cf_l = abs(c_l) ** 2.2
            zl = zm + (zc - zm) * cf_l
            l_row.append(((-xo, c_l * yo, zl), (us, v)))
        right_rows.append(r_row)
        left_rows.append(l_row)
    build_welded_slope(right_rows)
    build_welded_slope(left_rows)

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    # Give roof subtle thickness so upturned eaves never look paper-thin from below!
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.28
    solid.offset = -1.0
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    shade_smooth(obj)
    obj.data.materials.append(mat_roof)
    return obj


def add_sculpted_chiwen_and_ridges(col, prefix, base_w, base_d, ridge_len, z_base, height, eave_lift, mat_gold, beasts=7, xieshan=False):
    """Adds ornate gilded main ridge beam (正脊), curved sculpted Chiwen dragon finials (鸱吻),
    curving diagonal hip ridges (垂脊), and marching imperial ridge beasts (仙人走兽) on all 4 corners!"""
    hw = base_w * 0.5 + 0.45
    hd = base_d * 0.5 + 0.45
    hr = max(0.15, min(ridge_len * 0.5, hw - 0.5))
    z_top = z_base + height

    if ridge_len > 1.0:
        # Carved gilded main ridge beam
        add_box(col, f"{prefix}_MainRidge", (ridge_len + 0.8, 0.55, 0.68), (0, 0, z_top + 0.24), bevel=0.06, mat=mat_gold)
        # Twin sculpted curling Chiwen dragon finials (鎏金龙头鸱吻) gripping ridge ends
        for side in (-1, 1):
            rx = side * (hr + 0.1)
            chiwen_pts = [
                (rx, 0.0, z_top + 0.15, 0.34),
                (rx + side * 0.18, 0.0, z_top + 0.95, 0.30),
                (rx - side * 0.06, 0.0, z_top + 1.65, 0.24),
                (rx - side * 0.38, 0.0, z_top + 1.55, 0.16),
                (rx - side * 0.25, 0.0, z_top + 1.20, 0.11),
            ]
            add_tube(col, f"{prefix}_Chiwen_{side}", chiwen_pts, bevel_res=5, res_u=12, mat=mat_gold)

    # Diagonal curved hip ridges (垂脊) + sculpted immortal/beast figurines (仙人走兽) on all 4 corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            p0 = Vector((sx * hw, sy * hd, z_base + eave_lift + 0.18))
            p_end = Vector((sx * hr, sy * (0.2 if not xieshan else hd * 0.45), z_top + 0.12 if not xieshan else z_base + height * 0.45))
            p_mid = p0.lerp(p_end, 0.5)
            p_mid.z = z_base + (p_end.z - z_base) * 0.38 + eave_lift * 0.25
            pts = [
                (p0.x, p0.y, p0.z, 0.18),
                (p_mid.x, p_mid.y, p_mid.z, 0.22),
                (p_end.x, p_end.y, p_end.z, 0.22),
            ]
            add_tube(col, f"{prefix}_HipRidge_{sx}_{sy}", pts, bevel_res=4, res_u=10, mat=mat_gold)
            # Marching sculpted ridge beasts near each upturned flying eave corner!
            for b in range(beasts):
                t = 0.04 + b * 0.045
                bp = p0.lerp(p_mid, min(1.0, t * 2.0))
                add_lathe(
                    col,
                    f"{prefix}_Beast_{sx}_{sy}_{b}",
                    [(0.14, 0.0), (0.16, 0.14), (0.10, 0.36), (0.13, 0.48), (0.04, 0.58)],
                    segs=8,
                    loc=(bp.x, bp.y, bp.z + 0.12),
                    mat=mat_gold,
                )


def add_3d_dougong_ring(col, prefix, width, depth, z_eave, mat_hexi, mat_gold):
    """Adds real 3D protruding stepped wooden Dougong bracket clusters (立体三跳斗拱) around all 4 eaves."""
    step = 2.6
    # Front (-Y) & Back (+Y)
    nx = max(4, int(width / step))
    for i in range(nx + 1):
        px = -width * 0.5 + (i * width) / nx
        for sy in (-1, 1):
            py = sy * (depth * 0.5 + 0.42)
            add_box(col, f"{prefix}_DG_FB_L1_{i}_{sy}", (0.55, 0.65, 0.32), (px, py, z_eave), bevel=0.02, mat=mat_hexi)
            add_box(col, f"{prefix}_DG_FB_L2_{i}_{sy}", (0.72, 0.95, 0.28), (px, py + sy * 0.16, z_eave + 0.32), bevel=0.02, mat=mat_gold)
    # East (+X) & West (-X)
    ny = max(3, int(depth / step))
    for j in range(1, ny):
        py = -depth * 0.5 + (j * depth) / ny
        for sx in (-1, 1):
            px = sx * (width * 0.5 + 0.42)
            add_box(col, f"{prefix}_DG_LR_L1_{j}_{sx}", (0.65, 0.55, 0.32), (px, py, z_eave), bevel=0.02, mat=mat_hexi)
            add_box(col, f"{prefix}_DG_LR_L2_{j}_{sx}", (0.95, 0.72, 0.28), (px + sx * 0.16, py, z_eave + 0.32), bevel=0.02, mat=mat_gold)


def add_imperial_plaque_3d(col, title: str, loc, width, height, mat_lapis, mat_gold):
    """Creates an ornate beveled lapis-blue & gold signboard with REAL 3D extruded Chinese calligraphy (STKAITI)!"""
    add_box(col, f"PlaqueBoard_{title}", (width, 0.24, height), loc, bevel=0.03, mat=mat_lapis)
    # Ornate gilded outer frame bars
    bw = 0.18
    add_box(col, f"PlaqueTop_{title}", (width + 0.2, 0.32, bw), (loc[0], loc[1] - 0.04, loc[2] + height * 0.5), bevel=0.03, mat=mat_gold)
    add_box(col, f"PlaqueBot_{title}", (width + 0.2, 0.32, bw), (loc[0], loc[1] - 0.04, loc[2] - height * 0.5), bevel=0.03, mat=mat_gold)
    add_box(col, f"PlaqueL_{title}", (bw, 0.32, height + 0.2), (loc[0] - width * 0.5, loc[1] - 0.04, loc[2]), bevel=0.03, mat=mat_gold)
    add_box(col, f"PlaqueR_{title}", (bw, 0.32, height + 0.2), (loc[0] + width * 0.5, loc[1] - 0.04, loc[2]), bevel=0.03, mat=mat_gold)

    # True 3D extruded gilded calligraphy text facing South (-Y -> glTF +Z)
    tdata = bpy.data.curves.new(name=f"PlaqueText_{title}", type="FONT")
    tdata.body = title
    tdata.align_x = "CENTER"
    tdata.align_y = "CENTER"
    tdata.size = height * 0.58
    tdata.extrude = 0.06
    tdata.bevel_depth = 0.015
    tdata.resolution_u = 6
    if os.path.exists(FONT_PATH):
        tdata.font = bpy.data.fonts.load(FONT_PATH, check_existing=True)

    tobj = bpy.data.objects.new(f"PlaqueText_{title}", tdata)
    col.objects.link(tobj)
    tobj.location = (loc[0], loc[1] - 0.16, loc[2])
    tobj.rotation_euler = (math.radians(90), 0.0, 0.0)
    tobj.data.materials.append(mat_gold)

    bpy.ops.object.select_all(action="DESELECT")
    tobj.select_set(True)
    bpy.context.view_layer.objects.active = tobj
    bpy.ops.object.convert(target="MESH")


def build_imperial_hall(
    slug: str,
    title: str,
    width: float,
    depth: float,
    wall_h: float,
    roof_h: float,
    mats: dict,
    style: str = "double_wudian",  # 'double_wudian' | 'pyramidal' | 'double_xieshan'
    cols_x: int = 11,
    cols_y: int = 5,
):
    col = bpy.data.collections.new(f"Hall_{slug}")
    bpy.context.scene.collection.children.link(col)

    # 1. Core Crimson Wall Body + Recessed 3D Lattice Partition Doors (front -Y & rear +Y)
    add_box(col, f"{slug}_Core", (width - 2.8, depth - 3.0, wall_h), (0, 0, wall_h * 0.5), bevel=0.05, mat=mats["crimson"])
    door_w = width - 5.6
    door_h = wall_h - 1.1
    for sy in (-1, 1):
        add_box(col, f"{slug}_Doors_{sy}", (door_w, 0.34, door_h), (0, sy * ((depth - 2.9) * 0.5 + 0.12), door_h * 0.5), bevel=0.02, mat=mats["door"], uv_tile=0.45)

    # 2. Glossy Vermilion Lacquered Columns + Sculpted Hanbaiyu Lotus Drum Plinths (柱础)
    plinth_prof = [(0.66, 0.0), (0.64, 0.14), (0.58, 0.24), (0.54, 0.34), (0.44, 0.44)]
    col_prof = [(0.42, 0.42), (0.38, wall_h)]

    def place_col(px, py, idx_tag):
        add_lathe(col, f"{slug}_Plinth_{idx_tag}", plinth_prof, 16, (px, py, 0), mat=mats["marble"])
        add_lathe(col, f"{slug}_Pillar_{idx_tag}", col_prof, 16, (px, py, 0), mat=mats["pillar"])

    for i in range(cols_x):
        px = -width * 0.5 + 0.75 + (i * (width - 1.5)) / (cols_x - 1)
        place_col(px, -(depth * 0.5 - 0.65), f"F{i}")
        place_col(px, (depth * 0.5 - 0.65), f"B{i}")
    for j in range(1, cols_y - 1):
        py = -depth * 0.5 + 0.65 + (j * (depth - 1.3)) / (cols_y - 1)
        place_col(-(width * 0.5 - 0.75), py, f"L{j}")
        place_col((width * 0.5 - 0.75), py, f"R{j}")

    # 3. Hexi Painted Architrave Beam + Real 3D Protruding Dougong Bracket Clusters + Dark Eave Shadow Soffit
    add_box(col, f"{slug}_HexiBeam", (width + 0.6, depth + 0.6, 1.45), (0, 0, wall_h + 0.45), bevel=0.04, mat=mats["hexi"], uv_tile=0.32)
    add_3d_dougong_ring(col, f"{slug}_LowDG", width + 0.2, depth + 0.2, wall_h + 0.65, mats["hexi"], mats["gold"])
    add_box(col, f"{slug}_LowSoffit", (width + 3.4, depth + 3.2, 0.22), (0, 0, wall_h + 1.04), bevel=0.0, mat=mats["soffit"])

    # 4. Roof System (Wudian Double-Eave / Pyramidal Lotus Finial / Xieshan Double-Eave Gable)
    if style == "pyramidal":
        create_curved_chinese_roof(col, f"{slug}_PyrRoof", width + 5.6, depth + 5.6, 0.25, roof_h, wall_h + 1.1, 0.68, mats["roof"])
        add_sculpted_chiwen_and_ridges(col, f"{slug}_PyrRidges", width + 5.6, depth + 5.6, 0.25, wall_h + 1.1, roof_h, 0.68, mats["gold"], beasts=5)
        # Sculpted Multi-Tiered Gilded Lotus Pearl Finial (中和殿鎏金攒尖宝顶)
        z_fin = wall_h + 1.1 + roof_h
        fin_prof = [
            (1.45, z_fin - 0.1), (1.30, z_fin + 0.25), (0.95, z_fin + 0.55),
            (1.15, z_fin + 0.82), (0.72, z_fin + 1.15), (0.92, z_fin + 1.65),
            (0.88, z_fin + 2.05), (0.50, z_fin + 2.48), (0.28, z_fin + 2.95), (0.04, z_fin + 3.55),
        ]
        add_lathe(col, f"{slug}_GoldenFinial", fin_prof, 28, mat=mats["gold"])
    else:
        is_xieshan = (style == "double_xieshan")
        # Lower curved eave skirt (下檐)
        low_w, low_d, low_h = width + 6.4, depth + 6.2, 2.75
        create_curved_chinese_roof(col, f"{slug}_LowerRoof", low_w, low_d, width * 0.78, low_h, wall_h + 1.05, 0.68, mats["roof"])
        add_sculpted_chiwen_and_ridges(col, f"{slug}_LowRidges", low_w, low_d, width * 0.78, wall_h + 1.05, low_h, 0.68, mats["gold"], beasts=5)

        # Clerestory Hexi frieze + Upper 3D Dougong Ring
        up_base = wall_h + 2.75
        up_core_w, up_core_d = width * 0.84, depth * 0.76
        add_box(col, f"{slug}_Clerestory", (up_core_w, up_core_d, 2.35), (0, 0, up_base + 1.0), bevel=0.04, mat=mats["hexi"], uv_tile=0.32)
        add_3d_dougong_ring(col, f"{slug}_UpDG", up_core_w, up_core_d, up_base + 1.65, mats["hexi"], mats["gold"])
        add_box(col, f"{slug}_UpSoffit", (up_core_w + 2.6, up_core_d + 2.4, 0.22), (0, 0, up_base + 2.05), bevel=0.0, mat=mats["soffit"])

        # Upper Grand Roof (上檐: 重檐庑殿顶 vs 重檐歇山顶)
        up_w, up_d = width * 0.92 + 3.8, depth * 0.84 + 3.6
        ridge_len = width * (0.64 if is_xieshan else 0.56)
        create_curved_chinese_roof(col, f"{slug}_UpperRoof", up_w, up_d, ridge_len, roof_h, up_base + 2.1, 0.78, mats["roof"], xieshan_gable=is_xieshan)
        add_sculpted_chiwen_and_ridges(col, f"{slug}_UpRidges", up_w, up_d, ridge_len, up_base + 2.1, roof_h, 0.78, mats["gold"], beasts=8, xieshan=is_xieshan)

        # For Baohe Hall (保和殿 Xieshan), add ornate carved recessed gable walls (山花) & hanging fish (悬鱼)!
        if is_xieshan:
            gx = ridge_len * 0.5
            for sx in (-1, 1):
                add_box(col, f"{slug}_Gable_{sx}", (0.45, up_d * 0.44, roof_h * 0.46), (sx * gx, 0, up_base + 2.1 + roof_h * 0.68), bevel=0.03, mat=mats["hexi"])
                add_box(col, f"{slug}_Bofeng_{sx}", (0.55, 0.35, roof_h * 0.55), (sx * (gx + 0.15), 0, up_base + 2.1 + roof_h * 0.72), bevel=0.03, mat=mats["gold"])

    # 5. Imperial Gilded 3D Calligraphy Plaque facing South (-Y -> glTF +Z)
    add_imperial_plaque_3d(col, title, (0, -(depth * 0.5 + 0.58), wall_h + 0.35), min(4.8, width * 0.19), 2.0, mats["lapis"], mats["gold"])

    # Export multi-material Draco + WebP GLB (crisp tiling PBR textures embedded directly!)
    objs = [o for o in col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    hall = bpy.context.view_layer.objects.active
    hall.name = f"ForbiddenCity_{slug}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Center X/Y & snap bottom Z=0 cleanly
    bbox = [hall.matrix_world @ Vector(c) for c in hall.bound_box]
    cx = (min(v.x for v in bbox) + max(v.x for v in bbox)) * 0.5
    cy = (min(v.y for v in bbox) + max(v.y for v in bbox)) * 0.5
    min_z = min(v.z for v in bbox)
    hall.location = (-cx, -cy, -min_z)
    bpy.ops.object.transform_apply(location=True)

    glb_path = os.path.join(OUT_DIR, f"{slug}.glb")
    t0 = time.time()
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
    print(f"[Palace Hall GLB] {slug}.glb -> {len(hall.data.polygons)} faces, {os.path.getsize(glb_path) / 1024:.1f} KB ({time.time() - t0:.2f}s)", flush=True)
    return hall


# ======================================================================================
# HIGH-POLY SCULPTED IMPERIAL GUARDIAN BRONZE LIONS (雄狮踏绣球 / 雌狮戏幼狮)
# ======================================================================================

def make_gilded_imperial_bronze_shader(name="Mat_ImperialLionBronze"):
    """Cycles procedural antique gilded palace bronze: warm burnished gold-bronze on raised muscles/mane,
    deep oxidized dark umber-verdigris settling inside Cycles AO recesses + subtle hammered relief."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.85

    tc = nt.nodes.new("ShaderNodeTexCoord")
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.35

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 8.0

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 24.0

    mix_f = nt.nodes.new("ShaderNodeMix")
    mix_f.data_type = "FLOAT"
    mix_f.inputs["Factor"].default_value = 0.28

    ramp_c = nt.nodes.new("ShaderNodeValToRGB")
    ramp_c.color_ramp.elements[0].position = 0.14
    ramp_c.color_ramp.elements[0].color = (0.14, 0.12, 0.08, 1.0)  # Deep crevice bronze shadow
    e1 = ramp_c.color_ramp.elements.new(0.45)
    e1.color = (0.38, 0.28, 0.13, 1.0)  # Antique imperial bronze
    ramp_c.color_ramp.elements[1].position = 0.82
    ramp_c.color_ramp.elements[1].color = (0.78, 0.58, 0.22, 1.0)  # Burnished gilded highlight

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.15
    ramp_r.color_ramp.elements[0].color = (0.62, 0.62, 0.62, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.85
    ramp_r.color_ramp.elements[1].color = (0.20, 0.20, 0.20, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.01

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(ao.outputs["AO"], mix_f.inputs["A"])
    nt.links.new(noise.outputs["Fac"], mix_f.inputs["B"])
    nt.links.new(mix_f.outputs["Result"], ramp_c.inputs["Fac"])
    nt.links.new(mix_f.outputs["Result"], ramp_r.inputs["Fac"])
    nt.links.new(ramp_c.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_and_bake_guardian_lion(slug: str, is_male_east: bool, mat_lion_proc):
    """Sculpts a majestic seated Chinese Imperial Guardian Bronze Lion facing South (-Y -> glTF +Z).
    - Male (East): Right paw resting on carved openwork brocade globe (雄狮踏绣球)
    - Female (West): Left paw gently cradling a sculpted playful lion cub (雌狮戏幼狮)
    Then bakes 1024x1024 Cycles AO-crevice gilded bronze PBR textures into Draco WebP GLB!"""
    t0 = time.time()
    col = bpy.data.collections.new(f"Lion_{slug}")
    bpy.context.scene.collection.children.link(col)

    # Subtle bronze mounting plinth baseplate
    add_box(col, f"{slug}_BasePlate", (1.65, 2.15, 0.14), (0, 0.0, 0.07), bevel=0.04, segs=2, mat=mat_lion_proc)

    # 1. Seated Muscular Haunches & Arched Torso Spine
    add_uv_sphere(col, f"{slug}_Haunch", 0.56, (1.02, 1.18, 0.88), (0, 0.44, 0.58), mat=mat_lion_proc)
    torso_pts = [
        (0, 0.48, 0.58, 0.48),
        (0, 0.12, 0.96, 0.46),
        (0, -0.18, 1.38, 0.52),
        (0, -0.26, 1.66, 0.40),
    ]
    add_tube(col, f"{slug}_Torso", torso_pts, bevel_res=6, res_u=14, mat=mat_lion_proc)

    # Seated bent hind legs tucked cleanly on the baseplate
    for sx in (-1, 1):
        hind_pts = [
            (sx * 0.44, 0.48, 0.58, 0.24),
            (sx * 0.54, 0.22, 0.36, 0.20),
            (sx * 0.46, -0.05, 0.20, 0.17),
        ]
        add_tube(col, f"{slug}_HindLeg_{sx}", hind_pts, bevel_res=5, mat=mat_lion_proc)
        add_uv_sphere(col, f"{slug}_HindPaw_{sx}", 0.18, (1.1, 1.35, 0.7), (sx * 0.46, -0.12, 0.18), mat=mat_lion_proc)

    # 2. Planted Forelegs (One lifted onto the Brocade Globe / Lion Cub!)
    active_side = -1 if is_male_east else 1  # Viewer's left (-X) = lion's right paw!
    planted_side = -active_side

    # Planted straight muscular foreleg
    plant_pts = [
        (planted_side * 0.38, -0.18, 1.32, 0.22),
        (planted_side * 0.40, -0.36, 0.78, 0.18),
        (planted_side * 0.38, -0.52, 0.24, 0.16),
    ]
    add_tube(col, f"{slug}_PlantedLeg", plant_pts, bevel_res=5, mat=mat_lion_proc)
    add_uv_sphere(col, f"{slug}_PlantedPaw", 0.20, (1.15, 1.35, 0.72), (planted_side * 0.38, -0.60, 0.19), mat=mat_lion_proc)

    # Raised foreleg resting majestically on Brocade Globe (Male) or Lion Cub (Female)
    act_pts = [
        (active_side * 0.38, -0.18, 1.32, 0.22),
        (active_side * 0.46, -0.44, 0.96, 0.18),
        (active_side * 0.38, -0.66, 0.64, 0.16),
    ]
    add_tube(col, f"{slug}_RaisedLeg", act_pts, bevel_res=5, mat=mat_lion_proc)
    add_uv_sphere(col, f"{slug}_RaisedPaw", 0.19, (1.1, 1.3, 0.72), (active_side * 0.38, -0.72, 0.60), mat=mat_lion_proc)

    if is_male_east:
        # Carved Imperial Brocade Globe (镂空绣球) beneath right forepaw
        orb_loc = (active_side * 0.38, -0.72, 0.36)
        add_uv_sphere(col, f"{slug}_BrocadeOrb", 0.27, (1, 1, 1), orb_loc, segs=24, rings=16, mat=mat_lion_proc)
        # Decorative crossed brocade ribbons around the orb
        for rot_z in (0, 60, 120):
            add_lathe(col, f"{slug}_OrbBand_{rot_z}", [(0.26, -0.04), (0.295, 0.0), (0.26, 0.04)], 24, orb_loc, (90, 0, rot_z), mat=mat_lion_proc)
    else:
        # Sculpted Playful Lion Cub (幼狮) rolling playfully under lioness's left forepaw!
        cx, cy = active_side * 0.38, -0.72
        add_uv_sphere(col, f"{slug}_CubBody", 0.22, (1.25, 0.9, 0.85), (cx, cy, 0.28), (0, 0, 25), mat=mat_lion_proc)
        add_uv_sphere(col, f"{slug}_CubHead", 0.16, (1.0, 1.05, 0.95), (cx - active_side * 0.20, cy - 0.10, 0.36), mat=mat_lion_proc)
        add_uv_sphere(col, f"{slug}_CubPaw1", 0.08, (1, 1.2, 0.8), (cx, cy - 0.14, 0.44), mat=mat_lion_proc)

    # 3. Expressive Imperial Lion Head, Roaring Jaws, Spiral Mane Curls (螺髻) & Ceremonial Bell Collar
    head_turn = 14 if is_male_east else -14
    hx, hy, hz = 0.0, -0.34, 1.88
    add_uv_sphere(col, f"{slug}_HeadSkull", 0.42, (1.06, 1.12, 1.02), (hx, hy, hz), (0, 0, head_turn), mat=mat_lion_proc)
    # Broad flat snout & roaring lower jaw
    add_uv_sphere(col, f"{slug}_Snout", 0.24, (1.25, 1.15, 0.78), (hx, hy - 0.34, hz - 0.04), (0, 0, head_turn), mat=mat_lion_proc)
    add_uv_sphere(col, f"{slug}_LowerJaw", 0.22, (1.15, 1.10, 0.65), (hx, hy - 0.28, hz - 0.28), (18, 0, head_turn), mat=mat_lion_proc)
    # Bulging imperial brows & curled ears
    for sx in (-1, 1):
        add_uv_sphere(col, f"{slug}_Brow_{sx}", 0.13, (1.2, 0.9, 0.8), (hx + sx * 0.20, hy - 0.32, hz + 0.16), mat=mat_lion_proc)
        add_uv_sphere(col, f"{slug}_Ear_{sx}", 0.13, (0.85, 0.75, 1.15), (hx + sx * 0.38, hy - 0.02, hz + 0.24), mat=mat_lion_proc)

    # Ring of Sculpted Spiral Mane Curls (45 颗帝王螺髻鬓毛簇) framing head & shoulders!
    for ring_idx, (r_rad, z_off, y_off, count) in enumerate([
        (0.46, 0.06, 0.04, 14),
        (0.54, -0.18, 0.10, 14),
        (0.42, 0.26, 0.08, 10),
    ]):
        for k in range(count):
            ang = (k * 2.0 * math.pi) / count
            if math.sin(ang) < -0.58 and ring_idx < 2:
                continue  # Leave face open!
            mx = hx + math.cos(ang) * r_rad
            my = hy + y_off + math.sin(ang) * r_rad * 0.85
            mz = hz + z_off + math.sin(ang) * 0.08
            add_uv_sphere(col, f"{slug}_Mane_{ring_idx}_{k}", 0.125, (1.0, 1.0, 0.9), (mx, my, mz), segs=12, rings=8, mat=mat_lion_proc)

    # Ceremonial Hanging Collar + Sculpted Bronze Tassel Bell (胸前铃铛流苏)
    collar_pts = [
        (-0.36, -0.18, 1.54, 0.065),
        (-0.24, -0.44, 1.38, 0.072),
        (0.0, -0.54, 1.28, 0.080),
        (0.24, -0.44, 1.38, 0.072),
        (0.36, -0.18, 1.54, 0.065),
    ]
    add_tube(col, f"{slug}_BellCollar", collar_pts, bevel_res=5, mat=mat_lion_proc)
    add_uv_sphere(col, f"{slug}_CenterBell", 0.14, (1.0, 1.0, 1.15), (0.0, -0.56, 1.16), mat=mat_lion_proc)

    # Sweeping Curled Flame-Tail hugging the spine (卷曲火焰狮尾)
    tail_pts = [
        (0.0, 0.86, 0.42, 0.12),
        (0.08, 0.96, 0.78, 0.14),
        (0.0, 0.78, 1.16, 0.16),
        (-0.08, 0.56, 1.44, 0.12),
        (0.0, 0.48, 1.28, 0.06),
    ]
    add_tube(col, f"{slug}_FlameTail", tail_pts, bevel_res=5, mat=mat_lion_proc)

    # Join, unwrap, bake 1024x1024 Cycles AO-crevice Gilded Bronze PBR maps & export Draco WebP GLB!
    objs = [o for o in col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    lion = bpy.context.view_layer.objects.active
    lion.name = f"ForbiddenCity_{slug}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh = lion.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0003)
    bm.to_mesh(mesh)
    bm.free()

    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.active_index = 0

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT="ALL_FACES", PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False, PREF_BOX_DIV=32, PREF_MARGIN_DIV=0.14)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Hide other collections during AO bake
    for other_col in bpy.context.scene.collection.children:
        other_col.hide_render = (other_col != col)
        other_col.hide_viewport = (other_col != col)

    img_c = bpy.data.images.new(f"{slug}_Col", LION_TEX_RES, LION_TEX_RES, alpha=False)
    img_c.colorspace_settings.name = "sRGB"
    img_r = bpy.data.images.new(f"{slug}_Rough", LION_TEX_RES, LION_TEX_RES, alpha=False)
    img_r.colorspace_settings.name = "Non-Color"
    img_n = bpy.data.images.new(f"{slug}_Norm", LION_TEX_RES, LION_TEX_RES, alpha=False)
    img_n.colorspace_settings.name = "Non-Color"

    bpy.ops.object.select_all(action="DESELECT")
    lion.select_set(True)
    bpy.context.view_layer.objects.active = lion

    scene = bpy.context.scene
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    def bake_pass(img, btype, pure_color=False):
        nt = mat_lion_proc.node_tree
        saved_m = []
        if pure_color:
            for n in nt.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    saved_m.append((n, n.inputs["Metallic"].default_value))
                    n.inputs["Metallic"].default_value = 0.0
        for n in nt.nodes:
            n.select = False
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        tn.select = True
        nt.nodes.active = tn
        if pure_color:
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
        bpy.ops.object.bake(type=btype)
        for n, mv in saved_m:
            n.inputs["Metallic"].default_value = mv
        nt.nodes.remove(tn)

    bake_pass(img_c, "DIFFUSE", pure_color=True)
    bake_pass(img_r, "ROUGHNESS")
    bake_pass(img_n, "NORMAL")
    img_c.pack()
    img_r.pack()
    img_n.pack()

    final_mat = build_textured_bsdf(f"Mat_Baked_{slug}", img_c, img_r, img_n, metallic=0.84, norm_strength=0.9)
    lion.data.materials.clear()
    lion.data.materials.append(final_mat)

    bbox = [lion.matrix_world @ Vector(c) for c in lion.bound_box]
    cx = (min(v.x for v in bbox) + max(v.x for v in bbox)) * 0.5
    cy = (min(v.y for v in bbox) + max(v.y for v in bbox)) * 0.5
    min_z = min(v.z for v in bbox)
    lion.location = (-cx, -cy, -min_z)
    bpy.ops.object.transform_apply(location=True)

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
    print(f"[Palace Lion GLB] {slug}.glb -> {len(lion.data.polygons)} faces, {os.path.getsize(glb_path) / 1024:.1f} KB ({time.time() - t0:.2f}s)", flush=True)
    return lion


def render_showcase(assets):
    for c in bpy.context.scene.collection.children:
        c.hide_render = False
        c.hide_viewport = False

    studio = bpy.data.collections.new("PalaceShowcase")
    bpy.context.scene.collection.children.link(studio)

    # Arrange Taihe Hall center-back, Zhonghe & Baohe flanking, and both Sculpted Bronze Lions in front!
    assets["taihe-hall"].location = (0, 6.0, 0)
    assets["taihe-hall"].scale = (0.28, 0.28, 0.28)
    assets["zhonghe-hall"].location = (-9.5, 4.0, 0)
    assets["zhonghe-hall"].scale = (0.34, 0.34, 0.34)
    assets["baohe-hall"].location = (9.5, 4.0, 0)
    assets["baohe-hall"].scale = (0.28, 0.28, 0.28)
    assets["bronze-lion-west"].location = (-2.6, -4.5, 0)
    assets["bronze-lion-west"].scale = (1.35, 1.35, 1.35)
    assets["bronze-lion-east"].location = (2.6, -4.5, 0)
    assets["bronze-lion-east"].scale = (1.35, 1.35, 1.35)

    mat_floor = make_simple_pbr("ShowcaseFloor", (0.26, 0.24, 0.22), 0.72, 0.04)
    add_box(studio, "Floor", (44, 34, 0.2), (0, 0, -0.1), bevel=0.0, mat=mat_floor)

    world = bpy.data.worlds.new("ShowcaseSky")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.38, 0.56, 0.84, 1.0)
        bg.inputs["Strength"].default_value = 0.75

    sun = bpy.data.lights.new("ShowcaseSun", "SUN")
    sun.energy = 3.6
    sun.color = (1.0, 0.91, 0.75)
    sobj = bpy.data.objects.new("ShowcaseSun", sun)
    studio.objects.link(sobj)
    sobj.location = (18, -16, 18)
    sobj.rotation_euler = (Vector((0, 0, 2)) - sobj.location).to_track_quat("-Z", "Y").to_euler()

    cam = bpy.data.cameras.new("ShowcaseCam")
    cam.lens = 32.0
    cobj = bpy.data.objects.new("ShowcaseCam", cam)
    studio.objects.link(cobj)
    cobj.location = Vector((0, -17.5, 5.2))
    cobj.rotation_euler = (Vector((0, 1.5, 2.2)) - cobj.location).to_track_quat("-Z", "Y").to_euler()

    scene = bpy.context.scene
    scene.camera = cobj
    scene.view_settings.view_transform = "AgX"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 810
    scene.cycles.samples = 48
    scene.render.filepath = SHOWCASE_OUT
    bpy.ops.render.render(write_still=True)
    print(f"[Palace Showcase] Rendered -> {SHOWCASE_OUT}", flush=True)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[Palace Blend] Saved -> {BLEND_OUT}", flush=True)


def main():
    clear_scene()
    configure_cycles_gpu()

    mats = {
        "roof": make_glazed_tile_material(),
        "hexi": make_hexi_frieze_material(),
        "door": make_lattice_door_material(),
        "crimson": make_simple_pbr("Mat_PalaceCrimson", (0.52, 0.12, 0.09), 0.76, 0.02),
        "pillar": make_simple_pbr("Mat_VermilionLacquer", (0.58, 0.11, 0.08), 0.26, 0.06, coat=0.7),
        "gold": make_simple_pbr("Mat_ImperialGold", (0.94, 0.74, 0.24), 0.22, 0.90),
        "marble": make_simple_pbr("Mat_HanbaiyuPlinth", (0.86, 0.83, 0.76), 0.48, 0.03),
        "lapis": make_simple_pbr("Mat_PlaqueLapis", (0.06, 0.13, 0.26), 0.34, 0.15),
        "soffit": make_simple_pbr("Mat_EaveSoffit", (0.08, 0.05, 0.04), 0.92, 0.0),
    }
    mat_lion_proc = make_gilded_imperial_bronze_shader()

    assets = {}
    assets["taihe-hall"] = build_imperial_hall("taihe-hall", "太和殿", 44.0, 21.0, 9.2, 6.8, mats, "double_wudian", 12, 6)
    assets["zhonghe-hall"] = build_imperial_hall("zhonghe-hall", "中和殿", 16.0, 16.0, 6.4, 6.2, mats, "pyramidal", 4, 4)
    assets["baohe-hall"] = build_imperial_hall("baohe-hall", "保和殿", 34.0, 16.5, 7.4, 5.4, mats, "double_xieshan", 10, 5)
    assets["bronze-lion-east"] = build_and_bake_guardian_lion("bronze-lion-east", True, mat_lion_proc)
    assets["bronze-lion-west"] = build_and_bake_guardian_lion("bronze-lion-west", False, mat_lion_proc)

    render_showcase(assets)
    print("[DONE] All 5 high-detail Forbidden City GLB landmarks & guardian bronze lions exported!", flush=True)


if __name__ == "__main__":
    main()
