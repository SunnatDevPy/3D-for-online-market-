import * as THREE from 'three';
import { getShopAssets, LightmapName, ProductSheet, TextureName } from './assets';

/**
 * Materials of the rebuilt shop.
 *
 * Diffuse light is baked in Blender (lightmaps for the room, four numbers per product piece).
 * Reflections come from one capture of the shop itself (see EnvCapture), corrected for the room box.
 */

/** Point from which EnvCapture photographs the shop. */
export const ENV_POS = new THREE.Vector3(0.9, 1.7, 0.6);
const ROOM_MIN = new THREE.Vector3(-5.9, 0, -8.5);
const ROOM_MAX = new THREE.Vector3(4.17, 3.3, 8.5);

/** Real brightness of the LED bars, used while capturing reflections. */
const LED_CAPTURE = 330;
/** Brightness on screen: above 1 so it blooms softly, low enough for clean edges. */
const LED_DISPLAY = 5;

interface PatchOptions {
  /** Diffuse light comes from the per-instance aLight attribute. */
  instanceLight?: boolean;
  /** No baked light at all (glass): only keep reflections. */
  reflectionOnly?: boolean;
  /** normalMap holds the normal in RG and roughness in B. */
  packedNormalRoughness?: boolean;
  /** Extra GLSL, inserted after the colour map / after the lighting. */
  color?: string;
  specular?: string;
  pars?: string;
}

const ENV_CHUNK = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,',
  'reflectVec = roomReflect( reflectVec );\n\t\t\tvec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,'
);
const LIGHT_CHUNK = THREE.ShaderChunk.lights_fragment_maps.replace(
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  ''
);
const NORMAL_CHUNK = THREE.ShaderChunk.normal_fragment_maps
  .replace(
  'mapN.xy *= normalScale;',
  'mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );\n\tmapN.xy *= normalScale;'
)
  // slightly blurrier bumps: grain the size of one pixel would glitter in motion
  .replaceAll('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, vNormalMapUv, 1.0 )');
if (
  ENV_CHUNK === THREE.ShaderChunk.envmap_physical_pars_fragment ||
  LIGHT_CHUNK === THREE.ShaderChunk.lights_fragment_maps ||
  NORMAL_CHUNK === THREE.ShaderChunk.normal_fragment_maps
) {
  throw new Error('three.js shader chunks changed: update src/scene/materials.ts');
}

const vec3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

const PARS = /* glsl */ `
varying vec3 vRoomPos;
/** Bends a reflection direction so that the captured picture lines up with the walls. */
vec3 roomReflect( vec3 dir ) {
	vec3 a = ( ${vec3(ROOM_MAX)} - vRoomPos ) / dir;
	vec3 b = ( ${vec3(ROOM_MIN)} - vRoomPos ) / dir;
	vec3 m = max( a, b );
	float t = max( min( min( m.x, m.y ), m.z ), 0.0 );
	return vRoomPos + dir * t - ${vec3(ENV_POS)};
}
`;

/**
 * Where the normal changes a lot inside one pixel, the surface is made rougher there.
 * Without this, folds in the film sparkle on and off while the camera moves.
 */
const CALM_GLINTS = /* glsl */ `
	{
		vec3 nx = dFdx( normal ), ny = dFdy( normal );
		float spread = min( 0.75 * ( dot( nx, nx ) + dot( ny, ny ) ), 0.30 );
		material.roughness = sqrt( sqrt( pow4( material.roughness ) + spread ) );
	}`;

function patch<T extends THREE.MeshStandardMaterial>(mat: T, o: PatchOptions = {}): T {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoomPos;
${o.instanceLight ? 'attribute vec4 aLight;\nvarying vec4 vLight;' : ''}`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
	vec4 roomPos = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		roomPos = instanceMatrix * roomPos;
	#endif
	vRoomPos = ( modelMatrix * roomPos ).xyz;
	${o.instanceLight ? 'vLight = aLight;' : ''}`
      );

    let light = LIGHT_CHUNK;
    if (o.instanceLight) {
      light = /* glsl */ `
	vec3 wn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
	vec3 w2 = wn * wn;
	// minus signs carry which way the piece looks, see bake_products in build_shop.py
	float face = vLight.z < 0.0 ? 1.0 : - 1.0;
	float side = abs( vLight.z );
	float baked = w2.y * ( wn.y > 0.0 ? vLight.x : vLight.w ) + w2.x * ( vLight.y < 0.0 || wn.x * face > 0.0 ? abs( vLight.y ) : side * 0.5 ) + w2.z * side;
	irradiance += PI * baked * vec3( 0.985, 1.0, 1.0 );
${light}
	radiance *= clamp( baked * 1.1, 0.04, 1.0 );
	{
		// glint of the LED strip that runs along the front edge of the shelf above
		vec3 wv = normalize( cameraPosition - vRoomPos );
		vec3 r = reflect( - wv, wn );
		vec3 l = normalize( vec3( vec2( 0.36 * face, 0.93 ) * sqrt( max( 1.0 - r.z * r.z, 0.02 ) ), r.z ) );
		vec3 h = normalize( l + wv );
		float nl = saturate( dot( wn, l ) ), nv = saturate( dot( wn, wv ) ) + 1e-4;
		float al = max( pow2( material.roughness ), 0.03 );
		vec3 f = F_Schlick( material.specularColor, material.specularF90, saturate( dot( wv, h ) ) );
		reflectedLight.directSpecular += min( PI * vLight.x * nl * V_GGX_SmithCorrelated( al, nl, nv ) * D_GGX( al, saturate( dot( wn, h ) ) ), 14.0 ) * f * 0.75;
	}`;
    } else if (!o.reflectionOnly) {
      light += /* glsl */ `
	#ifdef USE_LIGHTMAP
		// dark places (inside the fridge, under shelves) must not mirror the bright hall
		radiance *= clamp( dot( lightMapIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * 0.6, 0.03, 1.0 );
	#endif`;
    }

    let f = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}${o.instanceLight ? 'varying vec4 vLight;\n' : ''}${o.pars ?? ''}`)
      .replace('#include <envmap_physical_pars_fragment>', ENV_CHUNK)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${CALM_GLINTS}`)
      .replace('#include <lights_fragment_maps>', light + (o.specular ?? ''));
    if (o.color) f = f.replace('#include <map_fragment>', `#include <map_fragment>\n${o.color}`);
    if (o.packedNormalRoughness) {
      f = f
        .replace('#include <normal_fragment_maps>', NORMAL_CHUNK)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = saturate( roughness * texture2D( normalMap, vNormalMapUv ).b );'
        );
    }
    shader.fragmentShader = f;
  };
  // materials with different patches must not share a compiled program
  const key = JSON.stringify(o);
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Crisp reflections of the ceiling LED bars, computed instead of sampled, so they never shimmer. */
const FLOOR_LEDS = /* glsl */ `
	radiance = min( radiance, vec3( 1.6 ) ); // the bars themselves are added below
	{
		vec3 wn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		vec3 wv = normalize( cameraPosition - vRoomPos );
		vec3 r = reflect( - wv, wn );
		float t = ( 3.22 - vRoomPos.y ) / max( r.y, 0.05 );
		vec2 hit = vRoomPos.xz + r.xz * t;
		float blur = 0.010 + t * material.roughness * material.roughness * 0.55;
		vec2 px = max( fwidth( hit ), vec2( blur ) );
		float led = 0.0;
		for ( int i = 0; i < 2; i ++ ) {
			float dx = abs( hit.x - ( i == 0 ? -1.95 : 2.35 ) ) - 0.016;
			led += ( 1.0 - smoothstep( - px.x, px.x, dx ) ) * min( 1.0, 0.032 / px.x );
		}
		// bars are 1.2 m long and repeat every 1.95 m
		float z = mod( hit.y + 7.5, 1.95 );
		float bar = smoothstep( - px.y, px.y, z ) * ( 1.0 - smoothstep( 1.2 - px.y, 1.2 + px.y, z ) );
		bar *= step( -7.6, hit.y ) * step( hit.y, 7.6 );
		float fres = 0.04 + 0.96 * pow( 1.0 - saturate( dot( wn, wv ) ), 5.0 );
		reflectedLight.indirectSpecular += vec3( 1.0, 0.98, 0.95 ) * led * bar * fres * 34.0;
	}`;

/** Open-cell grid ceiling, filtered exactly: it fades to its average instead of shimmering. */
const CEILING_PARS = /* glsl */ `
float gridLine( float x, float fw ) {
	const float period = 0.10, w = 0.011;
	float a = ( x - fw * 0.5 ) / period, b = ( x + fw * 0.5 ) / period, d = w / period;
	float ia = floor( a ) * d + min( fract( a ), d ), ib = floor( b ) * d + min( fract( b ), d );
	return clamp( ( ib - ia ) / ( b - a ), 0.0, 1.0 );
}
`;
const CEILING_COLOR = /* glsl */ `
	{
		vec2 p = vRoomPos.xz + 20.0;
		vec2 fw = max( fwidth( p ), vec2( 1e-4 ) );
		float gx = gridLine( p.x, fw.x ), gz = gridLine( p.y, fw.y );
		float blade = 1.0 - ( 1.0 - gx ) * ( 1.0 - gz );
		// at a low angle you look at the sides of the blades, not into the dark above them
		vec3 d = normalize( vRoomPos - cameraPosition );
		float sides = 1.0 - exp( - 0.45 * length( d.xz ) / max( d.y, 0.03 ) );
		diffuseColor.rgb = mix( vec3( 0.006, 0.007, 0.009 ) + vec3( 0.013, 0.014, 0.016 ) * sides, vec3( 0.072, 0.075, 0.08 ), blade );
	}`;

export interface ShopMaterials {
  floor: THREE.Material;
  ceiling: THREE.Material;
  led: THREE.MeshBasicMaterial;
  /** Baked material for a room or fridge part. */
  baked(name: string, map: LightmapName): THREE.Material;
  /** Parts that move or have no lightmap: door frames, track. */
  unbaked(name: string): THREE.Material;
  glass: THREE.Material;
  glassHover: THREE.Material;
  lid: THREE.Material;
  lidHover: THREE.Material;
  /** Products on the shelf (light per piece) and products in the hand, cart or on the belt. */
  productShelf(model: string): THREE.Material;
  productLoose(model: string): THREE.Material;
  /** Lit letters of the sign and the department names */
  letter: THREE.Material;
  /** Houses across the street */
  backdrop: THREE.Material;
}

const PLAIN: Record<string, { color: string; roughness: number }> = {
  black: { color: '#26282b', roughness: 0.42 },
  dark: { color: '#33373c', roughness: 0.55 },
  rail: { color: '#76839a', roughness: 0.38 },
  steel: { color: '#b4b9be', roughness: 0.3 },
  panel: { color: '#b0ada7', roughness: 0.6 },
  blue: { color: '#466884', roughness: 0.5 },
  white: { color: '#e8e8e4', roughness: 0.5 },
  cream: { color: '#e2d6be', roughness: 0.55 },
  band: { color: '#1c62a8', roughness: 0.35 },
  red: { color: '#b01a22', roughness: 0.45 },
  snow: { color: '#e2e8f0', roughness: 0.9 },
  yellow: { color: '#e8b824', roughness: 0.4 },
  iron: { color: '#2a2c30', roughness: 0.6 }
};

let cached: ShopMaterials | null = null;

export function getShopMaterials(): ShopMaterials {
  if (cached) return cached;
  const { tex, data } = getShopAssets();
  const lightMap = (name: LightmapName) => ({
    lightMap: tex[`lm_${name}`],
    // the bake stores (light / pi) / scale; three.js divides light by pi again
    lightMapIntensity: Math.PI * data.lightmapScale[name]
  });
  const flip = (s: number) => new THREE.Vector2(s, -s);

  const store = new Map<string, THREE.Material>();
  const memo = (key: string, make: () => THREE.Material) => {
    let m = store.get(key);
    if (!m) {
      m = make();
      m.name = key;
      store.set(key, m);
    }
    return m;
  };

  const glass = (blend: string, calm?: string) =>
    patch(
      new THREE.MeshStandardMaterial({
        color: blend,
        metalness: 1,
        roughness: 0.04,
        transparent: true,
        depthWrite: false,
        // reflections are added on top, what is behind only gets slightly darker
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.ConstantColorFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        blendColor: new THREE.Color(0.9, 0.925, 0.92)
      }),
      { reflectionOnly: true, specular: calm }
    );

  const sheetOf = new Map(data.products.map((p) => [p.key, p.sheet]));
  const sheet = (model: string): ProductSheet => sheetOf.get(model) ?? 'products';
  /** Street surfaces with their own picture */
  const PICTURES: Record<string, TextureName> = { pavement: 'pavement', granite: 'granite', asphalt: 'granite', awning: 'awning' };
  // the captured picture shows the hall, so nothing outside may mirror it
  const outdoors = { specular: '\n\tradiance = vec3( 0.0 );' };

  cached = {
    floor: patch(
      new THREE.MeshStandardMaterial({
        map: tex.floor,
        color: '#dedbd6',
        roughnessMap: tex.floor_rough,
        roughness: 0.5,
        ...lightMap('floor')
      }),
      { specular: FLOOR_LEDS }
    ),
    ceiling: patch(new THREE.MeshStandardMaterial({ roughness: 0.9, ...lightMap('ceiling') }), {
      pars: CEILING_PARS,
      color: CEILING_COLOR
    }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(LED_DISPLAY) }),
    baked: (name, map) =>
      memo(`${map}-${name}`, () => {
        if (name === 'wood') {
          return patch(
            new THREE.MeshStandardMaterial({
              map: tex.wood,
              color: '#e4d7c5',
              normalMap: tex.wood_nr,
              normalScale: flip(0.5),
              roughness: 1,
              ...lightMap(map)
            }),
            { packedNormalRoughness: true }
          );
        }
        if (map === 'outside') {
          return patch(
            new THREE.MeshStandardMaterial({
              ...(PICTURES[name] ? { map: tex[PICTURES[name]], roughness: 0.9 } : PLAIN[name]),
              ...lightMap(map)
            }),
            outdoors
          );
        }
        return patch(
          new THREE.MeshStandardMaterial({
            ...PLAIN[name],
            // thin joints between the wall panels: too dark a line would crawl at a distance
            ...(map === 'walls' && name === 'dark' ? { color: '#807d78' } : {}),
            ...lightMap(map)
          })
        );
      }),
    unbaked: (name) =>
      memo(
        `plain-${name}`,
        () => new THREE.MeshStandardMaterial({ ...PLAIN[name], ...(name === 'steel' ? { color: '#4b4f54' } : {}) })
      ),
    glass: glass('#3a3d3d'),
    glassHover: glass('#6b7478'),
    // lids lie flat under the ceiling bars: without a limit the bars would hide what is inside
    lid: glass('#3a3d3d', '\n\tradiance = min( radiance, vec3( 1.0 ) );'),
    lidHover: glass('#6b7478', '\n\tradiance = min( radiance, vec3( 1.0 ) );'),
    productShelf: (model) =>
      memo(`shelf-${sheet(model)}`, () =>
        patch(
          new THREE.MeshStandardMaterial({
            map: tex[sheet(model)],
            normalMap: tex[`${sheet(model)}_nr`],
            normalScale: flip(0.8),
            roughness: 1
          }),
          { instanceLight: true, packedNormalRoughness: true }
        )
      ),
    // hand, cart and belt: no baked light, lit by the captured room
    productLoose: (model) =>
      memo(`loose-${sheet(model)}`, () => new THREE.MeshStandardMaterial({ map: tex[sheet(model)], roughness: 0.45 })),
    letter: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.46, 1.38) }),
    backdrop: new THREE.MeshBasicMaterial({ map: tex.backdrop })
  };
  return cached;
}

/** Runs `fn` with the LED bars at their real brightness. */
export function withCaptureLeds(fn: () => void): void {
  const { led } = getShopMaterials();
  led.color.setScalar(LED_CAPTURE);
  fn();
  led.color.setScalar(LED_DISPLAY);
}
