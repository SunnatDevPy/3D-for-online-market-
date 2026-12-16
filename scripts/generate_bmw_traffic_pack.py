"""
BMW 10 Iconic Models — Traffic-Ready 3D Pack Generator for Blender 5.1+
-----------------------------------------------------------------------
Generates 10 famous, distinct, stylized-realistic low-poly BMW vehicles built for
game traffic systems (Blender, Three.js, Unity, Unreal, Godot):
  1. BMW M3 E30 (1988)          - Classic boxy DTM coupe, box flares, elevated rear wing
  2. BMW M5 E34 (1992)          - Classic executive boxy sports sedan
  3. BMW 750iL E38 (1998)       - Sleek long-wheelbase luxury flagship sedan
  4. BMW M5 E39 (2001)          - Balanced V8 sports sedan, Angel Eyes
  5. BMW M3 E46 (2003)          - Muscular coupe, hood powerdome, quad center M pipes
  6. BMW M5 E60 (2006)          - Hawk-eye V10 executive super-sedan, amber eyebrows
  7. BMW M5 F90 (2020)          - Modern wide-shoulder M super-sedan, carbon roof
  8. BMW M4 Competition G82     - Modern fastback coupe, tall vertical frameless kidneys
  9. BMW X5 M (F95)             - Flagship performance SUV, roof rails & roof wing
 10. BMW X6 M (G06)             - Flagship coupe-SUV (SAC), dramatic sloping fastback roof

Traffic-Ready Specs:
  - Real-world metric scale (meters), tires touch Z = 0.0 exactly
  - Front faces +Y in Blender (exports cleanly to Y-up Draco-compressed GLB)
  - Separate named Collection per car, parent Empty + Body + 4 spin/steer Wheels
  - Each wheel's origin is at its exact axle center (rotate X to spin, Z to steer)

Outputs:
  - blender/bmw_traffic_pack.blend
  - public/models/traffic/bmw_<slug>.glb (10 Draco-compressed traffic GLBs)
  - blender/bmw_traffic_showcase.png (all 10 cars uncropped)
  - blender/bmw_traffic_hero_closeup.png (front-3/4 detail inspection)
  - blender/bmw_traffic_rear_closeup.png (rear-3/4 taillight/exhaust inspection)
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler


# ---------------------------------------------------------------------------
# Output paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
BLENDER_OUT_DIR = os.path.join(PROJECT_ROOT, "blender")
GLB_OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models", "traffic")

os.makedirs(BLENDER_OUT_DIR, exist_ok=True)
os.makedirs(GLB_OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# BMW Catalog Specification (10 Iconic Models)
# ---------------------------------------------------------------------------
BMW_MODELS = [
    {
        "slug": "01_e30_m3",
        "name": "BMW_01_E30_M3",
        "title": "BMW M3 E30 (1988)",
        "length": 4.35,
        "width": 1.68,
        "height": 1.37,
        "wheelbase": 2.56,
        "wheel_radius": 0.31,
        "wheel_width": 0.22,
        "ground_clear": 0.14,
        "belt_z": 0.80,
        "hood_z": 0.77,
        "nose_z": 0.65,
        "trunk_z": 0.84,
        "cabin_front_y": 0.56,
        "roof_front_y": 0.14,
        "roof_rear_y": -0.82,
        "cabin_rear_y": -1.32,
        "roof_width_ratio": 0.77,
        "nose_taper": 0.88,
        "tail_taper": 0.90,
        "boxiness": 0.92,
        "fender_flare": 0.055,
        "paint": (0.72, 0.04, 0.04),  # Henna Red
        "caliper": (0.88, 0.10, 0.08),
        "rim_color": (0.86, 0.88, 0.90),
        "grille_style": "classic_narrow",
        "headlight_style": "quad_round",
        "taillight_style": "classic_block",
        "spoiler": "e30_wing",
        "exhaust": "dual_left",
        "body_type": "coupe",
        "roof_rails": False,
        "powerdome": False,
        "carbon_roof": False,
        "trim_black": True,
    },
    {
        "slug": "02_e34_m5",
        "name": "BMW_02_E34_M5",
        "title": "BMW M5 E34 (1992)",
        "length": 4.72,
        "width": 1.75,
        "height": 1.40,
        "wheelbase": 2.76,
        "wheel_radius": 0.32,
        "wheel_width": 0.23,
        "ground_clear": 0.14,
        "belt_z": 0.82,
        "hood_z": 0.78,
        "nose_z": 0.64,
        "trunk_z": 0.86,
        "cabin_front_y": 0.64,
        "roof_front_y": 0.16,
        "roof_rear_y": -0.96,
        "cabin_rear_y": -1.48,
        "roof_width_ratio": 0.77,
        "nose_taper": 0.86,
        "tail_taper": 0.88,
        "boxiness": 0.86,
        "fender_flare": 0.02,
        "paint": (0.025, 0.028, 0.036),  # Jet Black
        "caliper": (0.70, 0.72, 0.76),
        "rim_color": (0.84, 0.86, 0.89),
        "grille_style": "classic_wide",
        "headlight_style": "quad_round",
        "taillight_style": "classic_L",
        "spoiler": "subtle_lip",
        "exhaust": "dual_left",
        "body_type": "sedan",
        "roof_rails": False,
        "powerdome": False,
        "carbon_roof": False,
        "trim_black": False,
    },
    {
        "slug": "03_e38_750il",
        "name": "BMW_03_E38_750iL",
        "title": "BMW 750iL E38 (1998)",
        "length": 5.12,
        "width": 1.86,
        "height": 1.43,
        "wheelbase": 3.07,
        "wheel_radius": 0.33,
        "wheel_width": 0.24,
        "ground_clear": 0.14,
        "belt_z": 0.84,
        "hood_z": 0.80,
        "nose_z": 0.65,
        "trunk_z": 0.88,
        "cabin_front_y": 0.66,
        "roof_front_y": 0.10,
        "roof_rear_y": -1.10,
        "cabin_rear_y": -1.68,
        "roof_width_ratio": 0.76,
        "nose_taper": 0.84,
        "tail_taper": 0.86,
        "boxiness": 0.78,
        "fender_flare": 0.015,
        "paint": (0.03, 0.055, 0.11),  # Cosmos Midnight Blue-Black
        "caliper": (0.62, 0.66, 0.70),
        "rim_color": (0.88, 0.90, 0.92),
        "grille_style": "sleek_chrome",
        "headlight_style": "angel_eyes",
        "taillight_style": "classic_L",
        "spoiler": "none",
        "exhaust": "dual_split",
        "body_type": "sedan",
        "roof_rails": False,
        "powerdome": False,
        "carbon_roof": False,
        "trim_black": False,
    },
    {
        "slug": "04_e39_m5",
        "name": "BMW_04_E39_M5",
        "title": "BMW M5 E39 (2001)",
        "length": 4.78,
        "width": 1.80,
        "height": 1.42,
        "wheelbase": 2.83,
        "wheel_radius": 0.33,
        "wheel_width": 0.24,
        "ground_clear": 0.135,
        "belt_z": 0.84,
        "hood_z": 0.80,
        "nose_z": 0.64,
        "trunk_z": 0.89,
        "cabin_front_y": 0.60,
        "roof_front_y": 0.04,
        "roof_rear_y": -0.96,
        "cabin_rear_y": -1.54,
        "roof_width_ratio": 0.76,
        "nose_taper": 0.84,
        "tail_taper": 0.86,
        "boxiness": 0.68,
        "fender_flare": 0.025,
        "paint": (0.60, 0.65, 0.71),  # Titanium Silver Metallic
        "caliper": (0.10, 0.28, 0.84),
        "rim_color": (0.72, 0.75, 0.80),
        "grille_style": "sleek_chrome",
        "headlight_style": "angel_eyes",
        "taillight_style": "modern_L",
        "spoiler": "subtle_lip",
        "exhaust": "quad_m",
        "body_type": "sedan",
        "roof_rails": False,
        "powerdome": False,
        "carbon_roof": False,
        "trim_black": True,
    },
    {
        "slug": "05_e46_m3",
        "name": "BMW_05_E46_M3",
        "title": "BMW M3 E46 (2003)",
        "length": 4.49,
        "width": 1.78,
        "height": 1.36,
        "wheelbase": 2.73,
        "wheel_radius": 0.325,
        "wheel_width": 0.24,
        "ground_clear": 0.125,
        "belt_z": 0.81,
        "hood_z": 0.76,
        "nose_z": 0.61,
        "trunk_z": 0.86,
        "cabin_front_y": 0.50,
        "roof_front_y": -0.02,
        "roof_rear_y": -0.84,
        "cabin_rear_y": -1.44,
        "roof_width_ratio": 0.73,
        "nose_taper": 0.82,
        "tail_taper": 0.85,
        "boxiness": 0.60,
        "fender_flare": 0.045,
        "paint": (0.02, 0.44, 0.78),  # Laguna Seca Blue
        "caliper": (0.90, 0.68, 0.06),
        "rim_color": (0.84, 0.86, 0.90),
        "grille_style": "sleek_black",
        "headlight_style": "angel_eyes",
        "taillight_style": "modern_L",
        "spoiler": "ducktail",
        "exhaust": "quad_center",
        "body_type": "coupe",
        "roof_rails": False,
        "powerdome": True,
        "carbon_roof": False,
        "trim_black": True,
    },
    {
        "slug": "06_e60_m5",
        "name": "BMW_06_E60_M5",
        "title": "BMW M5 E60 (2006)",
        "length": 4.86,
        "width": 1.85,
        "height": 1.45,
        "wheelbase": 2.89,
        "wheel_radius": 0.34,
        "wheel_width": 0.25,
        "ground_clear": 0.135,
        "belt_z": 0.88,
        "hood_z": 0.83,
        "nose_z": 0.67,
        "trunk_z": 0.94,
        "cabin_front_y": 0.62,
        "roof_front_y": 0.04,
        "roof_rear_y": -0.98,
        "cabin_rear_y": -1.64,
        "roof_width_ratio": 0.75,
        "nose_taper": 0.82,
        "tail_taper": 0.85,
        "boxiness": 0.58,
        "fender_flare": 0.03,
        "paint": (0.19, 0.21, 0.26),  # Silverstone Dark Grey
        "caliper": (0.85, 0.10, 0.08),
        "rim_color": (0.80, 0.83, 0.87),
        "grille_style": "sleek_chrome",
        "headlight_style": "e60_hawkeye",
        "taillight_style": "modern_L",
        "spoiler": "subtle_lip",
        "exhaust": "quad_m",
        "body_type": "sedan",
        "roof_rails": False,
        "powerdome": False,
        "carbon_roof": False,
        "trim_black": True,
    },
    {
        "slug": "07_f90_m5",
        "name": "BMW_07_F90_M5",
        "title": "BMW M5 F90 (2020)",
        "length": 4.97,
        "width": 1.90,
        "height": 1.46,
        "wheelbase": 2.98,
        "wheel_radius": 0.35,
        "wheel_width": 0.27,
        "ground_clear": 0.13,
        "belt_z": 0.90,
        "hood_z": 0.84,
        "nose_z": 0.67,
        "trunk_z": 0.96,
        "cabin_front_y": 0.60,
        "roof_front_y": 0.02,
        "roof_rear_y": -1.04,
        "cabin_rear_y": -1.72,
        "roof_width_ratio": 0.74,
        "nose_taper": 0.83,
        "tail_taper": 0.85,
        "boxiness": 0.56,
        "fender_flare": 0.035,
        "paint": (0.04, 0.15, 0.66),  # Marina Bay Blue
        "caliper": (0.92, 0.70, 0.06),  # M Gold Ceramic
        "rim_color": (0.64, 0.67, 0.72),  # Bi-color Machined Forged
        "grille_style": "modern_wide_black",
        "headlight_style": "modern_double_L",
        "taillight_style": "modern_3d_L",
        "spoiler": "ducktail",
        "exhaust": "quad_m",
        "body_type": "sedan",
        "roof_rails": False,
        "powerdome": True,
        "carbon_roof": True,
        "trim_black": True,
    },
    {
        "slug": "08_g82_m4",
        "name": "BMW_08_G82_M4",
        "title": "BMW M4 Competition G82 (2023)",
        "length": 4.79,
        "width": 1.89,
        "height": 1.38,
        "wheelbase": 2.86,
        "wheel_radius": 0.345,
        "wheel_width": 0.27,
        "ground_clear": 0.12,
        "belt_z": 0.86,
        "hood_z": 0.80,
        "nose_z": 0.63,
        "trunk_z": 0.91,
        "cabin_front_y": 0.48,
        "roof_front_y": -0.06,
        "roof_rear_y": -0.96,
        "cabin_rear_y": -1.76,
        "roof_width_ratio": 0.72,
        "nose_taper": 0.82,
        "tail_taper": 0.84,
        "boxiness": 0.50,
        "fender_flare": 0.05,
        "paint": (0.015, 0.32, 0.19),  # Isle of Man Green
        "caliper": (0.88, 0.08, 0.08),
        "rim_color": (0.62, 0.64, 0.68),
        "grille_style": "g82_vertical",
        "headlight_style": "modern_double_L",
        "taillight_style": "modern_3d_L",
        "spoiler": "ducktail",
        "exhaust": "quad_m",
        "body_type": "coupe",
        "roof_rails": False,
        "powerdome": True,
        "carbon_roof": True,
        "trim_black": True,
    },
    {
        "slug": "09_x5m_f95",
        "name": "BMW_09_X5M_F95",
        "title": "BMW X5 M Competition (2022)",
        "length": 4.94,
        "width": 2.01,
        "height": 1.75,
        "wheelbase": 2.97,
        "wheel_radius": 0.40,
        "wheel_width": 0.30,
        "ground_clear": 0.21,
        "belt_z": 1.12,
        "hood_z": 1.07,
        "nose_z": 0.92,
        "trunk_z": 1.16,
        "cabin_front_y": 0.72,
        "roof_front_y": 0.14,
        "roof_rear_y": -1.84,
        "cabin_rear_y": -2.26,
        "roof_width_ratio": 0.79,
        "nose_taper": 0.86,
        "tail_taper": 0.88,
        "boxiness": 0.74,
        "fender_flare": 0.045,
        "paint": (0.88, 0.89, 0.91),  # Mineral White Metallic
        "caliper": (0.08, 0.26, 0.86),
        "rim_color": (0.66, 0.69, 0.74),
        "grille_style": "suv_angular_black",
        "headlight_style": "modern_double_L",
        "taillight_style": "modern_3d_L",
        "spoiler": "suv_roof_wing",
        "exhaust": "quad_m",
        "body_type": "suv",
        "roof_rails": True,
        "powerdome": True,
        "carbon_roof": False,
        "trim_black": True,
    },
    {
        "slug": "10_x6m_g06",
        "name": "BMW_10_X6M_G06",
        "title": "BMW X6 M Competition (2023)",
        "length": 4.94,
        "width": 2.02,
        "height": 1.68,
        "wheelbase": 2.97,
        "wheel_radius": 0.40,
        "wheel_width": 0.31,
        "ground_clear": 0.21,
        "belt_z": 1.13,
        "hood_z": 1.06,
        "nose_z": 0.91,
        "trunk_z": 1.18,
        "cabin_front_y": 0.68,
        "roof_front_y": 0.06,
        "roof_rear_y": -0.92,
        "cabin_rear_y": -2.14,
        "roof_width_ratio": 0.74,
        "nose_taper": 0.85,
        "tail_taper": 0.85,
        "boxiness": 0.56,
        "fender_flare": 0.05,
        "paint": (0.76, 0.22, 0.04),  # Sunset / Toronto Copper Orange
        "caliper": (0.90, 0.08, 0.08),
        "rim_color": (0.62, 0.65, 0.70),
        "grille_style": "suv_angular_illuminated",
        "headlight_style": "modern_double_L",
        "taillight_style": "x6_slim_L",
        "spoiler": "ducktail",
        "exhaust": "quad_m",
        "body_type": "sac",
        "roof_rails": False,
        "powerdome": True,
        "carbon_roof": False,
        "trim_black": True,
    },
]


# ---------------------------------------------------------------------------
# Material Library (Principled BSDF — Blender 5.1 clean, zero deprecation)
# ---------------------------------------------------------------------------
_MAT_CACHE = {}


def set_bsdf_input(bsdf, name, value):
    if name in bsdf.inputs:
        bsdf.inputs[name].default_value = value


def get_material(name, base_color, metallic=0.0, roughness=0.5, coat=0.0, coat_rough=0.08,
                 emission=None, emission_strength=0.0, alpha=1.0):
    if name in _MAT_CACHE:
        return _MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf is None:
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, "Base Color", (*base_color, 1.0))
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, "Coat Weight", coat)
    set_bsdf_input(bsdf, "Coat Roughness", coat_rough)
    set_bsdf_input(bsdf, "Alpha", alpha)
    if emission is not None and emission_strength > 0.0:
        set_bsdf_input(bsdf, "Emission Color", (*emission, 1.0))
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    _MAT_CACHE[name] = mat
    return mat


def init_shared_materials():
    return {
        "glass": get_material("BMW_Glass_Dark", (0.03, 0.05, 0.08), metallic=0.15, roughness=0.05, coat=1.0, coat_rough=0.02),
        "trim_black": get_material("BMW_Trim_GlossBlack", (0.02, 0.022, 0.026), metallic=0.18, roughness=0.16, coat=0.7),
        "matte_plastic": get_material("BMW_Matte_Plastic", (0.04, 0.042, 0.048), metallic=0.0, roughness=0.74),
        "carbon": get_material("BMW_Carbon_Roof", (0.045, 0.05, 0.058), metallic=0.35, roughness=0.20, coat=0.95),
        "chrome": get_material("BMW_Chrome", (0.90, 0.92, 0.95), metallic=0.98, roughness=0.07),
        "rubber": get_material("BMW_Tire_Rubber", (0.028, 0.029, 0.032), metallic=0.0, roughness=0.84),
        "rotor": get_material("BMW_Brake_Rotor", (0.48, 0.50, 0.54), metallic=0.90, roughness=0.30),
        "headlight_led": get_material("BMW_Headlight_LED", (0.96, 0.98, 1.0), roughness=0.06,
                                      emission=(0.94, 0.97, 1.0), emission_strength=4.8),
        "headlight_warm": get_material("BMW_Headlight_Classic", (1.0, 0.95, 0.80), roughness=0.10,
                                       emission=(1.0, 0.90, 0.70), emission_strength=3.8),
        "amber_led": get_material("BMW_Amber_LED", (1.0, 0.52, 0.03), roughness=0.10,
                                  emission=(1.0, 0.46, 0.02), emission_strength=3.6),
        "taillight_red": get_material("BMW_Taillight_LED", (0.78, 0.02, 0.02), roughness=0.08, coat=0.8,
                                      emission=(0.98, 0.04, 0.03), emission_strength=4.2),
        "taillight_housing": get_material("BMW_Taillight_Housing", (0.26, 0.015, 0.015), roughness=0.12, coat=0.9),
        "headlight_housing": get_material("BMW_Headlight_Housing", (0.04, 0.045, 0.055), metallic=0.45, roughness=0.20),
        "plate_white": get_material("BMW_Plate_White", (0.92, 0.93, 0.95), roughness=0.35),
        "plate_blue": get_material("BMW_Plate_Blue", (0.03, 0.22, 0.76), roughness=0.35),
        "badge_blue": get_material("BMW_Roundel_Blue", (0.02, 0.38, 0.88), metallic=0.2, roughness=0.15, coat=0.85),
        "badge_white": get_material("BMW_Roundel_White", (0.95, 0.96, 0.98), metallic=0.1, roughness=0.15, coat=0.85),
        "grille_glow": get_material("BMW_Grille_IconGlow", (0.96, 0.98, 1.0), roughness=0.08,
                                    emission=(0.92, 0.96, 1.0), emission_strength=2.8),
    }


# ---------------------------------------------------------------------------
# BMesh Construction Helpers
# ---------------------------------------------------------------------------
def add_box(bm, center, size, mat_idx=0, rot_euler=(0.0, 0.0, 0.0), bevel=0.0):
    sx, sy, sz = size
    mat = Matrix.Translation(center) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    faces = set()
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_idx
            faces.add(f)
    if bevel > 0.0:
        edges = list({e for f in faces for e in f.edges})
        bev = bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        for f in bev.get("faces", []):
            f.material_index = mat_idx
    return verts


def add_strut(bm, p0, p1, width_x, thick_n, mat_idx=0):
    """
    Create a flush, mathematically exact 3D pillar/strut connecting p0 -> p1.
    Never produces protruding horns or Euler gimbal artifacts!
    """
    p0 = Vector(p0)
    p1 = Vector(p1)
    vec = p1 - p0
    length = vec.length
    if length < 1e-4:
        return
    mid = (p0 + p1) * 0.5
    quat = vec.to_track_quat('Y', 'Z')
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4() @ Matrix.Diagonal((width_x, length, thick_n, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_cylinder(bm, center, radius_top, radius_bot, depth, segments=16, mat_idx=0, rot_euler=(0.0, 0.0, 0.0)):
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_bot,
        radius2=radius_top,
        depth=depth,
    )
    verts = res["verts"]
    mat = Matrix.Translation(center) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_idx
    return verts


def add_ring(bm, center, outer_r, inner_r, depth, segments=18, mat_idx=0, rot_euler=(0.0, 0.0, 0.0)):
    mat = Matrix.Translation(center) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    half_d = depth * 0.5
    rings = []
    for z in (-half_d, half_d):
        out_v = []
        in_v = []
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            ca, sa = math.cos(ang), math.sin(ang)
            out_v.append(bm.verts.new(mat @ Vector((ca * outer_r, sa * outer_r, z))))
            in_v.append(bm.verts.new(mat @ Vector((ca * inner_r, sa * inner_r, z))))
        rings.append((out_v, in_v))

    o0, i0 = rings[0]
    o1, i1 = rings[1]
    for k in range(segments):
        kn = (k + 1) % segments
        for q in (
            (o0[k], o0[kn], o1[kn], o1[k]),
            (i0[kn], i0[k], i1[k], i1[kn]),
            (i1[k], o1[k], o1[kn], i1[kn]),
            (o0[k], i0[k], i0[kn], o0[kn]),
        ):
            try:
                f = bm.faces.new(q)
                f.material_index = mat_idx
            except ValueError:
                pass


def add_fender_arch(bm, side, base_x, axle_y, axle_z, inner_r, outer_r, flare_out, mat_idx=0, segments=12):
    """
    Build a smooth curved 180-degree wheel-arch fender flare hugging the tire cleanly.
    Replaces flat shelf bars with authentic automotive wheel-arch curvature!
    """
    x_in = side * (base_x - 0.02)
    x_out = side * (base_x + flare_out)
    sections = []
    for i in range(segments + 1):
        # Arc from -12 deg to 192 deg (wrapping nicely down into rocker/bumper)
        t = i / segments
        ang = math.radians(-8.0 + t * 196.0)
        cy = axle_y + math.cos(ang) * inner_r
        cz = max(axle_z - inner_r * 0.55, axle_z + math.sin(ang) * inner_r)
        oy = axle_y + math.cos(ang) * outer_r
        oz = max(axle_z - inner_r * 0.55, axle_z + math.sin(ang) * outer_r)

        # 4-point lip cross section (inner-bottom, outer-bottom, outer-top, inner-top)
        ring = [
            bm.verts.new(Vector((x_in, cy, cz))),
            bm.verts.new(Vector((x_out, cy, cz))),
            bm.verts.new(Vector((x_out * 0.985 + x_in * 0.015, oy, oz))),
            bm.verts.new(Vector((x_in, oy, oz))),
        ]
        sections.append(ring)

    for s in range(len(sections) - 1):
        r0 = sections[s]
        r1 = sections[s + 1]
        for k in range(4):
            kn = (k + 1) % 4
            quad = (r0[k], r0[kn], r1[kn], r1[k]) if side > 0 else (r0[kn], r0[k], r1[k], r1[kn])
            try:
                f = bm.faces.new(quad)
                f.material_index = mat_idx
            except ValueError:
                pass

    # Cap ends
    for end_ring in (sections[0], sections[-1]):
        try:
            f = bm.faces.new(end_ring)
            f.material_index = mat_idx
        except ValueError:
            pass


def build_lofted_shell(bm, stations, mat_idx=0):
    ring_verts = [[bm.verts.new(Vector(p)) for p in pts] for pts in stations]
    n_pts = len(ring_verts[0])
    for s in range(len(ring_verts) - 1):
        r0 = ring_verts[s]
        r1 = ring_verts[s + 1]
        for i in range(n_pts):
            inext = (i + 1) % n_pts
            try:
                f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
                f.material_index = mat_idx
            except ValueError:
                pass

    for end_idx, reverse in ((0, True), (-1, False)):
        ring = ring_verts[end_idx]
        avg = sum((v.co for v in ring), Vector((0.0, 0.0, 0.0))) / len(ring)
        cv = bm.verts.new(avg)
        for i in range(n_pts):
            inext = (i + 1) % n_pts
            tri = (ring[inext], ring[i], cv) if reverse else (ring[i], ring[inext], cv)
            try:
                f = bm.faces.new(tri)
                f.material_index = mat_idx
            except ValueError:
                pass


def make_body_ring(y, half_w, bot_z, sill_z, mid_z, belt_z, top_z, top_w_ratio, crown=0.015):
    """11-point symmetric automotive cross-section with gentle center hood/roof camber."""
    tw = half_w * top_w_ratio
    bot_w = half_w * 0.82
    sill_w = half_w * 0.97
    mid_w = half_w
    belt_w = half_w * 0.96
    return [
        (-bot_w, y, bot_z),
        (-sill_w, y, sill_z),
        (-mid_w, y, mid_z),
        (-belt_w, y, belt_z),
        (-tw, y, top_z),
        (0.0, y, top_z + crown),
        (tw, y, top_z),
        (belt_w, y, belt_z),
        (mid_w, y, mid_z),
        (sill_w, y, sill_z),
        (bot_w, y, bot_z),
    ]


# ---------------------------------------------------------------------------
# Detailed Traffic Wheel (Visible Concave 5 Twin-Spoke M Rim + Caliper!)
# ---------------------------------------------------------------------------
def create_bmw_wheel(wheel_name, radius, width, is_left, mats, rim_mat, caliper_mat, collection):
    bm = bmesh.new()
    m_rubber, m_rim, m_chrome, m_rotor, m_caliper, m_blue = 0, 1, 2, 3, 4, 5

    seg_circ = 24
    rim_r = radius * 0.69
    half_w = width * 0.5
    tread_w = width * 0.42
    profile = [
        (-half_w * 0.80, rim_r * 0.94),
        (-half_w, rim_r * 1.10),
        (-half_w, radius * 0.93),
        (-tread_w, radius),
        (tread_w, radius),
        (half_w, radius * 0.93),
        (half_w, rim_r * 1.10),
        (half_w * 0.80, rim_r * 0.94),
    ]

    rings = []
    for i in range(seg_circ):
        ang = 2.0 * math.pi * i / seg_circ
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([bm.verts.new(Vector((px, ca * pr, sa * pr))) for px, pr in profile])

    np = len(profile)
    for i in range(seg_circ):
        inext = (i + 1) % seg_circ
        for p in range(np):
            pnext = (p + 1) % np
            try:
                f = bm.faces.new((rings[i][p], rings[i][pnext], rings[inext][pnext], rings[inext][p]))
                f.material_index = m_rubber
            except ValueError:
                pass

    side = -1.0 if is_left else 1.0

    # Rim outer barrel lip (bright metallic)
    add_ring(
        bm,
        center=(side * half_w * 0.30, 0.0, 0.0),
        outer_r=rim_r * 1.02,
        inner_r=rim_r * 0.86,
        depth=width * 0.56,
        segments=24,
        mat_idx=m_rim,
        rot_euler=(0.0, math.pi * 0.5, 0.0),
    )

    # Dark inner wheel barrel backing (prevents body paint from showing through spokes!)
    add_cylinder(
        bm,
        center=(side * half_w * 0.26, 0.0, 0.0),
        radius_top=rim_r * 0.87,
        radius_bot=rim_r * 0.87,
        depth=width * 0.06,
        segments=20,
        mat_idx=m_rubber,
        rot_euler=(0.0, math.pi * 0.5, 0.0),
    )

    # Metallic brake rotor disc (sits cleanly in front of dark backing, behind spokes!)
    add_cylinder(
        bm,
        center=(side * half_w * 0.32, 0.0, 0.0),
        radius_top=rim_r * 0.66,
        radius_bot=rim_r * 0.66,
        depth=width * 0.05,
        segments=18,
        mat_idx=m_rotor,
        rot_euler=(0.0, math.pi * 0.5, 0.0),
    )

    # Vivid M Brake Caliper (clearly visible between the spokes!)
    add_box(
        bm,
        center=(side * half_w * 0.40, -rim_r * 0.46, rim_r * 0.22),
        size=(width * 0.14, rim_r * 0.28, rim_r * 0.48),
        mat_idx=m_caliper,
        rot_euler=(0.35, 0.0, 0.0),
        bevel=0.008,
    )

    # 5 Twin-Spoke Concave M Alloy Spokes (slight concave dish toward hub!)
    for pair in range(5):
        base_ang = pair * (2.0 * math.pi / 5.0)
        for offset in (-0.19, 0.19):
            ang = base_ang + offset
            p_hub = Vector((side * half_w * 0.56, math.cos(ang) * rim_r * 0.18, math.sin(ang) * rim_r * 0.18))
            p_rim = Vector((side * half_w * 0.84, math.cos(ang) * rim_r * 0.90, math.sin(ang) * rim_r * 0.90))
            add_strut(bm, p_hub, p_rim, width_x=width * 0.11, thick_n=rim_r * 0.085, mat_idx=m_rim)

    # Center hub cap + BMW blue center roundel
    add_cylinder(
        bm,
        center=(side * half_w * 0.58, 0.0, 0.0),
        radius_top=rim_r * 0.24,
        radius_bot=rim_r * 0.26,
        depth=width * 0.16,
        segments=14,
        mat_idx=m_rim,
        rot_euler=(0.0, math.pi * 0.5, 0.0),
    )
    add_cylinder(
        bm,
        center=(side * half_w * 0.68, 0.0, 0.0),
        radius_top=rim_r * 0.12,
        radius_bot=rim_r * 0.12,
        depth=0.014,
        segments=12,
        mat_idx=m_blue,
        rot_euler=(0.0, math.pi * 0.5, 0.0),
    )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(wheel_name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    mesh.materials.append(mats["rubber"])
    mesh.materials.append(rim_mat)
    mesh.materials.append(mats["chrome"])
    mesh.materials.append(mats["rotor"])
    mesh.materials.append(caliper_mat)
    mesh.materials.append(mats["badge_blue"])

    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new(wheel_name, mesh)
    collection.objects.link(obj)
    mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    mod.split_angle = math.radians(38.0)
    return obj


# ---------------------------------------------------------------------------
# Build Complete Sculpted BMW Vehicle
# ---------------------------------------------------------------------------
def build_bmw_vehicle(spec, shared_mats, location_xy=(0.0, 0.0)):
    col = bpy.data.collections.new(spec["name"])
    bpy.context.scene.collection.children.link(col)

    root = bpy.data.objects.new(spec["name"], None)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = 0.6
    root.location = (location_xy[0], location_xy[1], 0.0)
    col.objects.link(root)

    paint_mat = get_material(
        f"BMW_Paint_{spec['slug']}",
        spec["paint"],
        metallic=0.68 if spec["slug"] != "09_x5m_f95" else 0.30,
        roughness=0.17,
        coat=1.0,
        coat_rough=0.04,
    )
    rim_mat = get_material(
        f"BMW_Rim_{spec['slug']}",
        spec["rim_color"],
        metallic=0.92,
        roughness=0.16,
    )
    caliper_mat = get_material(
        f"BMW_Caliper_{spec['slug']}",
        spec["caliper"],
        metallic=0.35,
        roughness=0.24,
        coat=0.6,
    )

    body_materials = [
        paint_mat,                         # 0
        shared_mats["glass"],              # 1
        shared_mats["trim_black"],         # 2
        shared_mats["matte_plastic"],      # 3
        shared_mats["chrome"],             # 4
        shared_mats["headlight_led"],      # 5
        shared_mats["headlight_warm"],     # 6
        shared_mats["amber_led"],          # 7
        shared_mats["taillight_red"],      # 8
        shared_mats["taillight_housing"],  # 9
        shared_mats["headlight_housing"],  # 10
        shared_mats["plate_white"],        # 11
        shared_mats["plate_blue"],         # 12
        shared_mats["badge_blue"],         # 13
        shared_mats["badge_white"],        # 14
        shared_mats["carbon"],             # 15
        shared_mats["grille_glow"],        # 16
    ]
    (
        M_PAINT, M_GLASS, M_BLACK, M_MATTE, M_CHROME,
        M_LED, M_WARM, M_AMBER, M_TAIL_LED, M_TAIL_BG,
        M_HEAD_BG, M_PLATE_W, M_PLATE_B, M_BADGE_B, M_BADGE_W,
        M_CARBON, M_GLOW
    ) = range(len(body_materials))

    trim_idx = M_BLACK if spec["trim_black"] else M_CHROME

    L = spec["length"]
    W = spec["width"]
    H = spec["height"]
    half_L = L * 0.5
    half_W = W * 0.5
    gc = spec["ground_clear"]
    belt_z = spec["belt_z"]
    hood_z = spec["hood_z"]
    nose_z = spec["nose_z"]
    trunk_z = spec["trunk_z"]
    wb = spec["wheelbase"]
    wr = spec["wheel_radius"]
    ww = spec["wheel_width"]

    front_y = wb * 0.5 + 0.08
    rear_y = -wb * 0.5 + 0.08

    bm = bmesh.new()

    # =====================================================================
    # 1. SCULPTED LOWER BODY SHELL (Aerodynamic Sloping Hood & Tapered Nose!)
    # =====================================================================
    nose_hw = half_W * spec["nose_taper"]
    tail_hw = half_W * spec["tail_taper"]
    mid_z = gc + (belt_z - gc) * 0.46
    sill_z = gc + 0.075
    nose_mid_z = gc + (nose_z - gc) * 0.52

    lower_stations = [
        # Rear bumper tip
        make_body_ring(-half_L, tail_hw * 0.86, gc + 0.07, gc + 0.14, mid_z, trunk_z - 0.06, trunk_z - 0.03, 0.82, 0.01),
        # Rear bumper corner
        make_body_ring(-half_L + 0.18, tail_hw * 0.98, gc + 0.03, sill_z + 0.02, mid_z, trunk_z - 0.01, trunk_z, 0.88, 0.015),
        # Rear axle haunch
        make_body_ring(rear_y, half_W, gc, sill_z, mid_z, belt_z + 0.02, trunk_z, 0.90, 0.018),
        # Mid cabin doors
        make_body_ring(0.0, half_W * 0.985, gc, sill_z, mid_z, belt_z, belt_z + 0.01, 0.91, 0.015),
        # Front windshield cowl
        make_body_ring(spec["cabin_front_y"], half_W * 0.985, gc, sill_z, mid_z, belt_z - 0.01, hood_z + 0.02, 0.90, 0.018),
        # Front axle
        make_body_ring(front_y, half_W * 0.985, gc, sill_z, mid_z, hood_z - 0.02, hood_z - 0.01, 0.87, 0.020),
        # Mid-front hood slope
        make_body_ring(half_L - 0.34, nose_hw * 0.96, gc + 0.01, sill_z + 0.01, nose_mid_z + 0.03, nose_z + 0.05, nose_z + 0.07, 0.84, 0.018),
        # Front nose / grille header
        make_body_ring(half_L - 0.08, nose_hw * 0.91, gc + 0.02, gc + 0.09, nose_mid_z, nose_z, nose_z + 0.015, 0.78, 0.012),
        # Front bumper valance tip
        make_body_ring(half_L, nose_hw * 0.78, gc + 0.03, gc + 0.09, nose_mid_z - 0.02, nose_z - 0.045, nose_z - 0.035, 0.70, 0.008),
    ]
    build_lofted_shell(bm, lower_stations, mat_idx=M_PAINT)

    # =====================================================================
    # 2. FLUSH GREENHOUSE & EXACT TRACKED PILLARS (Zero Sticking-Out Fins!)
    # =====================================================================
    cab_base_z = belt_z - 0.02
    roof_w = half_W * spec["roof_width_ratio"]
    cab_w = half_W * 0.90

    # Inner dark tinted greenhouse glass
    glass_stations = [
        make_body_ring(spec["cabin_rear_y"], cab_w * 0.93, cab_base_z, cab_base_z + 0.04,
                       cab_base_z + 0.09, cab_base_z + 0.13,
                       trunk_z + (0.04 if spec["body_type"] != "suv" else 0.12), 0.92, 0.01),
        make_body_ring(spec["roof_rear_y"], cab_w * 0.92, cab_base_z, cab_base_z + 0.12,
                       (cab_base_z + H) * 0.5, H - 0.06, H - 0.025, spec["roof_width_ratio"] / 0.90, 0.022),
        make_body_ring(spec["roof_front_y"], cab_w * 0.93, cab_base_z, cab_base_z + 0.12,
                       (cab_base_z + H) * 0.5, H - 0.05, H - 0.025, spec["roof_width_ratio"] / 0.90, 0.022),
        make_body_ring(spec["cabin_front_y"], cab_w * 0.94, cab_base_z, cab_base_z + 0.04,
                       cab_base_z + 0.08, cab_base_z + 0.10, belt_z + 0.02, 0.92, 0.01),
    ]
    build_lofted_shell(bm, glass_stations, mat_idx=M_GLASS)

    # Sculpted Painted (or Carbon) Roof Cap sitting flush over greenhouse top
    roof_mat = M_CARBON if spec["carbon_roof"] else M_PAINT
    roof_stations = [
        make_body_ring(spec["roof_rear_y"] - 0.03, roof_w * 1.01, H - 0.048, H - 0.042, H - 0.035, H - 0.025, H - 0.012, 0.92, 0.022),
        make_body_ring((spec["roof_front_y"] + spec["roof_rear_y"]) * 0.5, roof_w * 1.02, H - 0.045, H - 0.038, H - 0.030, H - 0.020, H - 0.006, 0.92, 0.026),
        make_body_ring(spec["roof_front_y"] + 0.03, roof_w * 1.01, H - 0.048, H - 0.042, H - 0.035, H - 0.025, H - 0.012, 0.92, 0.020),
    ]
    build_lofted_shell(bm, roof_stations, mat_idx=roof_mat)

    # Flush A, B, C (and SUV D) Pillars using mathematically exact add_strut!
    for side in (-1.0, 1.0):
        # A-pillar: exact base-of-windshield corner -> exact front roof corner
        a_bot = Vector((side * cab_w * 0.93, spec["cabin_front_y"] - 0.01, belt_z - 0.01))
        a_top = Vector((side * roof_w * 0.97, spec["roof_front_y"] + 0.01, H - 0.038))
        add_strut(bm, a_bot, a_top, width_x=0.062, thick_n=0.068, mat_idx=M_PAINT)

        # Roof side drip rail (front roof corner -> rear roof corner)
        c_top = Vector((side * roof_w * 0.97, spec["roof_rear_y"] - 0.01, H - 0.038))
        add_strut(bm, a_top, c_top, width_x=0.068, thick_n=0.060, mat_idx=M_PAINT)

        # C-pillar (BMW Hofmeister kink wide rear pillar): rear roof corner -> rear deck corner
        c_bot = Vector((side * cab_w * 0.92, spec["cabin_rear_y"] + 0.04, belt_z - 0.01))
        c_thick = 0.16 if spec["body_type"] in ("coupe", "sac") else 0.13
        add_strut(bm, c_top, c_bot, width_x=0.072, thick_n=c_thick, mat_idx=M_PAINT)

        # B-pillar (gloss-black window divider flush against side glass)
        b_y = (spec["roof_front_y"] + spec["roof_rear_y"]) * 0.5 + (0.06 if spec["body_type"] == "sedan" else -0.06)
        b_bot = Vector((side * cab_w * 0.925, b_y, belt_z - 0.01))
        b_top = Vector((side * roof_w * 0.97, b_y, H - 0.038))
        add_strut(bm, b_bot, b_top, width_x=0.045, thick_n=0.095, mat_idx=M_BLACK)

        # D-pillar for X5 SUV (flush vertical divider between rear door & cargo window)
        if spec["body_type"] == "suv":
            d_y = spec["roof_rear_y"] + 0.62
            d_bot = Vector((side * cab_w * 0.925, d_y, belt_z - 0.01))
            d_top = Vector((side * roof_w * 0.97, d_y, H - 0.038))
            add_strut(bm, d_bot, d_top, width_x=0.048, thick_n=0.09, mat_idx=M_BLACK)

        # Window beltline trim strip
        trim_len = (spec["cabin_front_y"] - spec["cabin_rear_y"]) * 0.88
        trim_y = (spec["cabin_front_y"] + spec["cabin_rear_y"]) * 0.5
        add_box(bm, center=(side * (half_W * 0.92), trim_y, belt_z + 0.002), size=(0.026, trim_len, 0.024), mat_idx=trim_idx)

        # Aerodynamic side mirror
        mir_y = spec["cabin_front_y"] - 0.16
        add_box(bm, center=(side * (half_W * 0.95), mir_y, belt_z + 0.04), size=(0.09, 0.045, 0.035), mat_idx=M_BLACK)
        add_box(bm, center=(side * (half_W + 0.06), mir_y - 0.02, belt_z + 0.075),
                size=(0.14, 0.095, 0.078), mat_idx=M_PAINT, bevel=0.018)

        # Door handle(s)
        handle_ys = [b_y + 0.28, b_y - 0.52] if spec["body_type"] in ("sedan", "suv", "sac") else [b_y + 0.16]
        for hy in handle_ys:
            add_box(
                bm,
                center=(side * (half_W * 0.995), hy, belt_z - 0.12),
                size=(0.028, 0.135, 0.028),
                mat_idx=M_PAINT if spec["boxiness"] < 0.8 else M_BLACK,
                bevel=0.005,
            )

    # Shark-fin roof antenna on modern BMWs
    if spec["boxiness"] < 0.65 or spec["body_type"] in ("suv", "sac"):
        add_box(
            bm,
            center=(0.0, spec["roof_rear_y"] + 0.24, H + 0.022),
            size=(0.042, 0.14, 0.048),
            mat_idx=M_PAINT,
            rot_euler=(-0.22, 0.0, 0.0),
            bevel=0.01,
        )

    # Roof rails for X5 SUV
    if spec["roof_rails"]:
        roof_len = spec["roof_front_y"] - spec["roof_rear_y"]
        roof_mid_y = (spec["roof_front_y"] + spec["roof_rear_y"]) * 0.5
        for side in (-1.0, 1.0):
            add_box(
                bm,
                center=(side * roof_w * 0.85, roof_mid_y, H + 0.032),
                size=(0.038, roof_len * 0.86, 0.042),
                mat_idx=M_BLACK,
                bevel=0.01,
            )

    # Subtle Hood Powerdome (sloped to match hood!)
    if spec["powerdome"]:
        dome_y = (spec["cabin_front_y"] + half_L) * 0.5 - 0.10
        dome_len = (half_L - spec["cabin_front_y"]) * 0.54
        hood_slope = -math.atan2(hood_z - nose_z, half_L - spec["cabin_front_y"])
        dome_z = (hood_z + nose_z) * 0.5 + 0.05
        add_box(
            bm,
            center=(0.0, dome_y, dome_z),
            size=(W * 0.30, dome_len, 0.032),
            mat_idx=M_PAINT,
            rot_euler=(hood_slope, 0.0, 0.0),
            bevel=0.012,
        )

    # =====================================================================
    # 3. RECESSED INNER WHEEL WELLS & CURVED 180° FENDER ARCHES!
    # =====================================================================
    arch_r = wr + 0.042
    flare = spec["fender_flare"]
    for side in (-1.0, 1.0):
        for axle_y in (front_y, rear_y):
            # Dark inner wheel-well backing (tucked cleanly INBOARD behind tire so rims are 100% visible!)
            add_cylinder(
                bm,
                center=(side * (half_W - ww * 1.02), axle_y, wr),
                radius_top=arch_r,
                radius_bot=arch_r,
                depth=ww * 0.45,
                segments=18,
                mat_idx=M_MATTE,
                rot_euler=(0.0, math.pi * 0.5, 0.0),
            )
            # Smooth curved semicircular fender arch lip hugging the wheel!
            add_fender_arch(
                bm,
                side=side,
                base_x=half_W * 0.98,
                axle_y=axle_y,
                axle_z=wr,
                inner_r=arch_r,
                outer_r=arch_r + 0.075,
                flare_out=max(0.025, flare),
                mat_idx=M_PAINT,
                segments=12,
            )

        # Lower side skirt / rocker blade
        skirt_len = (front_y - rear_y) - arch_r * 2.08
        add_box(
            bm,
            center=(side * (half_W * 0.98), (front_y + rear_y) * 0.5, gc + 0.042),
            size=(0.055, max(0.5, skirt_len), 0.085),
            mat_idx=M_BLACK if spec["trim_black"] else M_MATTE,
            bevel=0.012,
        )

    # =====================================================================
    # 4. FRONT FASCIA: ICONIC BMW KIDNEY GRILLES, HEADLIGHTS & AIR DAMS
    # =====================================================================
    front_face_y = half_L - 0.05
    grille_z = gc + (nose_z - gc) * 0.60
    g_style = spec["grille_style"]

    # Front black lower splitter & three-section M air intakes
    intake_z = gc + (nose_z - gc) * 0.25
    add_box(
        bm,
        center=(0.0, front_face_y + 0.01, gc + 0.025),
        size=(nose_hw * 1.66, 0.12, 0.042),
        mat_idx=M_BLACK,
        bevel=0.01,
    )
    add_box(
        bm,
        center=(0.0, front_face_y + 0.042, intake_z),
        size=(nose_hw * 0.88, 0.04, (nose_z - gc) * 0.24),
        mat_idx=M_MATTE,
    )
    for side in (-1.0, 1.0):
        add_box(
            bm,
            center=(side * nose_hw * 0.58, front_face_y + 0.01, intake_z + 0.005),
            size=(nose_hw * 0.30, 0.055, (nose_z - gc) * 0.24),
            mat_idx=M_MATTE,
        )

    # Era-Specific Twin Kidney Grilles
    if g_style == "classic_narrow":
        add_box(bm, center=(0.0, front_face_y + 0.02, grille_z), size=(nose_hw * 1.56, 0.05, 0.155), mat_idx=M_MATTE)
        kw, kh, ksep = 0.105, 0.185, 0.068
        frame_m = M_CHROME
        slat_n = 4
    elif g_style == "classic_wide":
        add_box(bm, center=(0.0, front_face_y + 0.02, grille_z), size=(nose_hw * 1.58, 0.05, 0.15), mat_idx=M_MATTE)
        kw, kh, ksep = 0.15, 0.165, 0.09
        frame_m = M_CHROME
        slat_n = 5
    elif g_style in ("sleek_chrome", "sleek_black"):
        kw, kh, ksep = 0.22, 0.155, 0.135
        frame_m = M_CHROME if g_style == "sleek_chrome" else M_BLACK
        slat_n = 6
    elif g_style == "modern_wide_black":
        kw, kh, ksep = 0.29, 0.20, 0.16
        frame_m = M_BLACK
        slat_n = 7
    elif g_style == "g82_vertical":
        kw, kh, ksep = 0.22, 0.38, 0.125
        grille_z = gc + (nose_z - gc) * 0.48
        frame_m = M_BLACK
        slat_n = 0
    elif g_style in ("suv_angular_black", "suv_angular_illuminated"):
        kw, kh, ksep = 0.34, 0.28, 0.185
        frame_m = M_GLOW if g_style == "suv_angular_illuminated" else M_BLACK
        slat_n = 7
    else:
        kw, kh, ksep = 0.22, 0.17, 0.13
        frame_m = M_CHROME
        slat_n = 5

    for side in (-1.0, 1.0):
        kx = side * ksep
        add_box(bm, center=(kx, front_face_y + 0.042, grille_z), size=(kw, 0.045, kh), mat_idx=frame_m, bevel=0.012)
        add_box(bm, center=(kx, front_face_y + 0.052, grille_z), size=(kw - 0.04, 0.032, kh - 0.04), mat_idx=M_MATTE)
        if slat_n > 0:
            for s in range(slat_n):
                t = (s + 1) / (slat_n + 1) - 0.5
                add_box(
                    bm,
                    center=(kx + t * (kw - 0.05), front_face_y + 0.062, grille_z),
                    size=(0.011, 0.018, kh - 0.044),
                    mat_idx=M_BLACK if frame_m != M_CHROME else M_CHROME,
                )
        else:
            for s in range(6):
                t = (s + 1) / 7.0 - 0.5
                add_box(
                    bm,
                    center=(kx, front_face_y + 0.062, grille_z + t * (kh - 0.055)),
                    size=(kw - 0.042, 0.018, 0.015),
                    mat_idx=M_BLACK,
                )

    # Signature BMW Headlights
    hl_style = spec["headlight_style"]
    hl_z = gc + (nose_z - gc) * (0.62 if g_style != "g82_vertical" else 0.72)
    hl_x = nose_hw * 0.62

    for side in (-1.0, 1.0):
        if hl_style == "quad_round":
            for ox in (-0.072, 0.072):
                add_cylinder(
                    bm,
                    center=(side * hl_x + ox, front_face_y + 0.045, hl_z),
                    radius_top=0.056,
                    radius_bot=0.060,
                    depth=0.032,
                    segments=14,
                    mat_idx=M_WARM,
                    rot_euler=(math.pi * 0.5, 0.0, 0.0),
                )
            add_box(bm, center=(side * (nose_hw * 0.80), front_face_y + 0.01, hl_z),
                    size=(0.065, 0.055, 0.095), mat_idx=M_AMBER)

        elif hl_style == "angel_eyes":
            add_box(bm, center=(side * hl_x, front_face_y + 0.022, hl_z),
                    size=(0.31, 0.055, 0.13), mat_idx=M_HEAD_BG, rot_euler=(0.0, 0.0, -side * 0.12), bevel=0.012)
            for ox in (-0.068, 0.068):
                add_ring(
                    bm,
                    center=(side * hl_x + ox, front_face_y + 0.052, hl_z),
                    outer_r=0.048,
                    inner_r=0.031,
                    depth=0.015,
                    segments=16,
                    mat_idx=M_LED,
                    rot_euler=(math.pi * 0.5, 0.0, 0.0),
                )
            add_box(bm, center=(side * (hl_x + side * 0.13), front_face_y + 0.012, hl_z + 0.008),
                    size=(0.055, 0.05, 0.095), mat_idx=M_AMBER)

        elif hl_style == "e60_hawkeye":
            add_box(bm, center=(side * hl_x, front_face_y + 0.02, hl_z),
                    size=(0.35, 0.06, 0.135), mat_idx=M_HEAD_BG, rot_euler=(0.0, side * 0.12, -side * 0.14), bevel=0.012)
            for ox in (-0.068, 0.068):
                add_ring(
                    bm,
                    center=(side * hl_x + ox, front_face_y + 0.050, hl_z - 0.008),
                    outer_r=0.046,
                    inner_r=0.030,
                    depth=0.015,
                    segments=16,
                    mat_idx=M_LED,
                    rot_euler=(math.pi * 0.5, 0.0, 0.0),
                )
            add_box(bm, center=(side * (hl_x + side * 0.03), front_face_y + 0.042, hl_z + 0.054),
                    size=(0.31, 0.024, 0.024), mat_idx=M_AMBER, rot_euler=(0.0, side * 0.12, -side * 0.14))

        else:
            hw = 0.34 if spec["body_type"] in ("suv", "sac") else 0.31
            add_box(bm, center=(side * hl_x, front_face_y + 0.040, hl_z),
                    size=(hw, 0.055, 0.11), mat_idx=M_HEAD_BG, rot_euler=(0.0, 0.0, -side * 0.10), bevel=0.012)
            for ox in (-0.068, 0.068):
                add_box(bm, center=(side * hl_x + ox, front_face_y + 0.068, hl_z - 0.022),
                        size=(0.098, 0.016, 0.020), mat_idx=M_LED)
                add_box(bm, center=(side * hl_x + ox + side * 0.040, front_face_y + 0.068, hl_z + 0.006),
                        size=(0.020, 0.016, 0.062), mat_idx=M_LED)

    # Hood BMW Roundel Badge
    badge_y = half_L - 0.16
    badge_z = nose_z + 0.046
    add_cylinder(bm, center=(0.0, badge_y, badge_z), radius_top=0.042, radius_bot=0.044,
                 depth=0.008, segments=16, mat_idx=M_CHROME)
    add_cylinder(bm, center=(0.0, badge_y, badge_z + 0.004), radius_top=0.032, radius_bot=0.032,
                 depth=0.006, segments=14, mat_idx=M_BADGE_B)
    add_box(bm, center=(0.011, badge_y + 0.011, badge_z + 0.006), size=(0.020, 0.020, 0.006), mat_idx=M_BADGE_W)
    add_box(bm, center=(-0.011, badge_y - 0.011, badge_z + 0.006), size=(0.020, 0.020, 0.006), mat_idx=M_BADGE_W)

    # =====================================================================
    # 5. REAR FASCIA: L-SHAPED TAILLIGHTS, DIFFUSER, EXHAUSTS & SPOILER
    # =====================================================================
    rear_face_y = -half_L + 0.02
    tl_z = gc + (trunk_z - gc) * 0.72
    tl_x = tail_hw * 0.62
    tl_style = spec["taillight_style"]

    for side in (-1.0, 1.0):
        if tl_style == "classic_block":
            add_box(bm, center=(side * tl_x, rear_face_y - 0.01, tl_z),
                    size=(0.36, 0.045, 0.13), mat_idx=M_TAIL_BG, bevel=0.008)
            add_box(bm, center=(side * tl_x, rear_face_y - 0.030, tl_z - 0.018),
                    size=(0.32, 0.018, 0.068), mat_idx=M_TAIL_LED)
            add_box(bm, center=(side * (tl_x + side * 0.08), rear_face_y - 0.030, tl_z + 0.032),
                    size=(0.13, 0.018, 0.032), mat_idx=M_AMBER)
        elif tl_style == "x6_slim_L":
            add_box(bm, center=(side * (tail_hw * 0.54), rear_face_y - 0.01, tl_z + 0.02),
                    size=(0.60, 0.045, 0.075), mat_idx=M_TAIL_BG, bevel=0.008)
            add_box(bm, center=(side * (tail_hw * 0.54), rear_face_y - 0.030, tl_z + 0.02),
                    size=(0.56, 0.02, 0.038), mat_idx=M_TAIL_LED)
        else:
            add_box(bm, center=(side * tl_x, rear_face_y - 0.01, tl_z),
                    size=(0.42, 0.048, 0.135), mat_idx=M_TAIL_BG, bevel=0.01)
            add_box(bm, center=(side * tl_x, rear_face_y - 0.030, tl_z - 0.032),
                    size=(0.38, 0.022, 0.032), mat_idx=M_TAIL_LED)
            add_box(bm, center=(side * (tl_x + side * 0.15), rear_face_y - 0.030, tl_z + 0.014),
                    size=(0.060, 0.022, 0.10), mat_idx=M_TAIL_LED)
            if tl_style == "modern_3d_L":
                add_box(bm, center=(side * (tl_x - side * 0.02), rear_face_y - 0.030, tl_z + 0.030),
                        size=(0.28, 0.02, 0.022), mat_idx=M_TAIL_LED)

    # Trunk BMW Roundel + License Plates
    add_cylinder(bm, center=(0.0, rear_face_y - 0.020, tl_z + 0.045), radius_top=0.036, radius_bot=0.036,
                 depth=0.012, segments=14, mat_idx=M_BADGE_B, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    for py, pz in ((front_face_y + 0.060, intake_z + 0.015), (rear_face_y - 0.024, tl_z - 0.055)):
        add_box(bm, center=(0.0, py, pz), size=(0.42, 0.014, 0.10), mat_idx=M_PLATE_W)
        add_box(bm, center=(-0.185, py + (0.002 if py > 0 else -0.002), pz), size=(0.042, 0.015, 0.10), mat_idx=M_PLATE_B)

    # Rear Diffuser + Exhaust Pipes
    diff_z = gc + 0.075
    add_box(bm, center=(0.0, rear_face_y + 0.005, diff_z),
            size=(tail_hw * 1.54, 0.08, 0.13), mat_idx=M_BLACK if spec["trim_black"] else M_MATTE, bevel=0.015)

    ex = spec["exhaust"]
    if ex == "dual_left":
        pipe_xs = [-tail_hw * 0.54, -tail_hw * 0.42]
    elif ex == "dual_split":
        pipe_xs = [-tail_hw * 0.56, tail_hw * 0.56]
    elif ex == "quad_center":
        pipe_xs = [-0.26, -0.15, 0.15, 0.26]
    else:
        pipe_xs = [-tail_hw * 0.60, -tail_hw * 0.47, tail_hw * 0.47, tail_hw * 0.60]

    for px in pipe_xs:
        add_ring(
            bm,
            center=(px, rear_face_y - 0.032, diff_z - 0.01),
            outer_r=0.042,
            inner_r=0.031,
            depth=0.078,
            segments=12,
            mat_idx=M_CHROME,
            rot_euler=(math.pi * 0.5, 0.0, 0.0),
        )

    # Model-Specific Rear Spoilers
    sp = spec["spoiler"]
    if sp == "e30_wing":
        wing_y = -half_L + 0.22
        wing_z = trunk_z + 0.145
        add_box(bm, center=(0.0, wing_y, wing_z), size=(tail_hw * 1.72, 0.19, 0.036), mat_idx=M_PAINT, bevel=0.008)
        for side in (-1.0, 1.0):
            add_box(bm, center=(side * tail_hw * 0.82, wing_y + 0.01, trunk_z + 0.075),
                    size=(0.042, 0.20, 0.16), mat_idx=M_PAINT)
    elif sp == "ducktail":
        add_box(
            bm,
            center=(0.0, -half_L + 0.18, trunk_z + 0.025),
            size=(tail_hw * 1.50, 0.11, 0.042),
            mat_idx=M_BLACK,
            rot_euler=(0.24, 0.0, 0.0),
            bevel=0.01,
        )
    elif sp == "subtle_lip":
        add_box(
            bm,
            center=(0.0, -half_L + 0.16, trunk_z + 0.016),
            size=(tail_hw * 1.44, 0.065, 0.026),
            mat_idx=M_PAINT,
            bevel=0.008,
        )
    elif sp == "suv_roof_wing":
        add_box(
            bm,
            center=(0.0, spec["roof_rear_y"] - 0.10, H - 0.022),
            size=(roof_w * 1.90, 0.22, 0.052),
            mat_idx=M_PAINT,
            rot_euler=(-0.10, 0.0, 0.0),
            bevel=0.014,
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body_mesh = bpy.data.meshes.new(spec["name"] + "_Body_Mesh")
    bm.to_mesh(body_mesh)
    bm.free()

    for m in body_materials:
        body_mesh.materials.append(m)

    body_mesh.polygons.foreach_set("use_smooth", [True] * len(body_mesh.polygons))
    body_mesh.update()

    body_obj = bpy.data.objects.new(spec["name"] + "_Body", body_mesh)
    body_obj.parent = root
    col.objects.link(body_obj)

    mod = body_obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    mod.split_angle = math.radians(38.0)

    # =====================================================================
    # 6. FOUR SPIN/STEER-READY WHEELS (Ground Contact Exactly at Z = 0.0)
    # =====================================================================
    track_half = half_W - ww * 0.36 + (0.02 if flare > 0.035 else 0.0)
    wheel_specs = [
        ("Wheel_FL", -track_half, front_y, True),
        ("Wheel_FR",  track_half, front_y, False),
        ("Wheel_RL", -track_half, rear_y, True),
        ("Wheel_RR",  track_half, rear_y, False),
    ]
    wheels = []
    for w_suffix, wx, wy, is_left in wheel_specs:
        w_obj = create_bmw_wheel(
            f"{spec['name']}_{w_suffix}",
            radius=wr,
            width=ww,
            is_left=is_left,
            mats=shared_mats,
            rim_mat=rim_mat,
            caliper_mat=caliper_mat,
            collection=col,
        )
        w_obj.parent = root
        w_obj.location = (wx, wy, wr)
        wheels.append(w_obj)

    return root, col, [body_obj] + wheels


# ---------------------------------------------------------------------------
# Export Each Car Individually to Draco-Compressed GLB (Origin = 0,0,0)
# ---------------------------------------------------------------------------
def export_car_glb(root, objects, filepath):
    saved_loc = root.location.copy()
    root.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )

    root.location = saved_loc
    bpy.context.view_layer.update()


# ---------------------------------------------------------------------------
# Studio Lighting & Multi-Angle Verification Renders
# ---------------------------------------------------------------------------
def setup_studio_and_render():
    scene = bpy.context.scene
    avail_engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    if 'BLENDER_EEVEE' in avail_engines:
        scene.render.engine = 'BLENDER_EEVEE'
    elif 'BLENDER_EEVEE_NEXT' in avail_engines:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    else:
        scene.render.engine = 'CYCLES'

    studio_col = bpy.data.collections.new("Studio_Environment")
    scene.collection.children.link(studio_col)

    bpy.ops.mesh.primitive_plane_add(size=90.0, location=(0.0, 0.0, -0.002))
    floor = bpy.context.active_object
    floor.name = "Studio_Asphalt_Floor"
    floor_mat = get_material("Studio_Floor_Mat", (0.14, 0.15, 0.17), metallic=0.05, roughness=0.48)
    floor.data.materials.append(floor_mat)
    for c in list(floor.users_collection):
        c.objects.unlink(floor)
    studio_col.objects.link(floor)

    dash_mat = get_material("Lane_Dash_White", (0.82, 0.84, 0.86), roughness=0.6)
    for ix in range(-14, 15, 3):
        bpy.ops.mesh.primitive_plane_add(size=1.0, location=(ix, 0.0, 0.002))
        d = bpy.context.active_object
        d.scale = (1.4, 0.16, 1.0)
        d.data.materials.append(dash_mat)
        for c in list(d.users_collection):
            c.objects.unlink(d)
        studio_col.objects.link(d)

    world = bpy.data.worlds.new("BMW_Studio_World")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") if world.node_tree else None
    if bg is None:
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.34, 0.38, 0.46, 1.0)
        bg.inputs["Strength"].default_value = 0.90

    sun_data = bpy.data.lights.new("Studio_Key_Sun", type='SUN')
    sun_data.energy = 3.4
    sun_data.color = (1.0, 0.97, 0.92)
    sun_obj = bpy.data.objects.new("Studio_Key_Sun", sun_data)
    sun_obj.rotation_euler = (math.radians(46), math.radians(10), math.radians(-38))
    studio_col.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("Studio_Fill_Area", type='AREA')
    fill_data.energy = 5000.0
    fill_data.size = 20.0
    fill_data.color = (0.82, 0.90, 1.0)
    fill_obj = bpy.data.objects.new("Studio_Fill_Area", fill_data)
    fill_obj.location = (-13.0, 15.0, 10.5)
    fill_obj.rotation_euler = (math.radians(52), 0.0, math.radians(-135))
    studio_col.objects.link(fill_obj)

    rim_data = bpy.data.lights.new("Studio_Rim_Area", type='AREA')
    rim_data.energy = 4200.0
    rim_data.size = 22.0
    rim_data.color = (1.0, 0.94, 0.86)
    rim_obj = bpy.data.objects.new("Studio_Rim_Area", rim_data)
    rim_obj.location = (13.0, -15.0, 9.5)
    rim_obj.rotation_euler = (math.radians(58), 0.0, math.radians(40))
    studio_col.objects.link(rim_obj)

    scene.view_settings.exposure = 0.0
    scene.render.image_settings.file_format = 'PNG'

    cam_data = bpy.data.cameras.new("Showcase_Camera")
    cam_obj = bpy.data.objects.new("Showcase_Camera", cam_data)
    studio_col.objects.link(cam_obj)
    scene.camera = cam_obj

    def aim_camera(cam, pos, target):
        cam.location = Vector(pos)
        direction = Vector(target) - Vector(pos)
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    # Render 1: Full 10-Car Overview (All 10 cars completely inside frame!)
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    cam_data.lens = 36.0
    aim_camera(cam_obj, (13.2, 16.5, 9.4), (0.0, -0.2, 0.5))
    scene.render.filepath = os.path.join(BLENDER_OUT_DIR, "bmw_traffic_showcase.png")
    bpy.ops.render.render(write_still=True)

    # Render 2: Front-3/4 Hero Close-Up (G82 M4, F90 M5, X5 M, X6 M — verify arches, spokes, kidneys!)
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    cam_data.lens = 48.0
    aim_camera(cam_obj, (8.6, 3.8, 2.0), (1.8, -3.5, 0.72))
    scene.render.filepath = os.path.join(BLENDER_OUT_DIR, "bmw_traffic_hero_closeup.png")
    bpy.ops.render.render(write_still=True)

    # Render 3: Rear-3/4 Close-Up (E30 Wing, E34, E38, E39, E46 & Modern L-Taillights + Quad Pipes!)
    cam_data.lens = 44.0
    aim_camera(cam_obj, (-9.8, -11.6, 2.6), (-1.2, -2.5, 0.72))
    scene.render.filepath = os.path.join(BLENDER_OUT_DIR, "bmw_traffic_rear_closeup.png")
    bpy.ops.render.render(write_still=True)

    # Reset camera to full 10-car overview for saving .blend
    cam_data.lens = 36.0
    aim_camera(cam_obj, (13.2, 16.5, 9.4), (0.0, -0.2, 0.5))


# ---------------------------------------------------------------------------
# Main Execution
# ---------------------------------------------------------------------------
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shared_mats = init_shared_materials()

    spacing_x = 3.35
    row_y = [3.5, -3.5]

    stats = []
    for idx, spec in enumerate(BMW_MODELS):
        row = idx // 5
        col_i = idx % 5
        x = (col_i - 2.0) * spacing_x
        y = row_y[row]

        root, col, objs = build_bmw_vehicle(spec, shared_mats, location_xy=(x, y))

        depsgraph = bpy.context.evaluated_depsgraph_get()
        total_tris = 0
        for obj in objs:
            eval_obj = obj.evaluated_get(depsgraph)
            eval_mesh = eval_obj.to_mesh()
            eval_mesh.calc_loop_triangles()
            total_tris += len(eval_mesh.loop_triangles)
            eval_obj.to_mesh_clear()

        glb_path = os.path.join(GLB_OUT_DIR, f"bmw_{spec['slug']}.glb")
        export_car_glb(root, objs, glb_path)
        size_kb = os.path.getsize(glb_path) / 1024.0
        stats.append((spec["title"], total_tris, size_kb, os.path.basename(glb_path)))

    setup_studio_and_render()

    blend_path = os.path.join(BLENDER_OUT_DIR, "bmw_traffic_pack.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    print("\n================ BMW 10-MODEL TRAFFIC PACK SUMMARY ================")
    for title, tris, kb, fname in stats:
        print(f"  {title:<32} | {tris:>5} tris | {kb:>6.1f} KB | {fname}")
    print(f"Saved Blender file: {blend_path}")
    print("===================================================================\n")


if __name__ == "__main__":
    main()
