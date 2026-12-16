import * as THREE from 'three';
import { getBoardTexture } from '../r3f/adTextures';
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
  /** Stands in the street: no reflections of the hall, dark after closing time */
  outdoors?: boolean;
  /** Its picture of the surroundings is the street, not the hall */
  streetEnv?: boolean;
  /** Has no baked light: the picture of the street also lights it */
  streetLit?: boolean;
  /** Extra GLSL, inserted after the colour map / after the lighting. */
  color?: string;
  specular?: string;
  emissive?: string;
  pars?: string;
  /** GLSL for how much snow lies here, 0 to 1; `up` is 1 on level ground. Only used in winter. */
  snow?: string;
  /** The blue channel of the normal map says where the cloth is, see blender/people.py */
  peopleNormals?: boolean;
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

const SNOW_PARS = /* glsl */ `
varying vec3 vOwnPos;
float snowHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float snowNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( snowHash( i ), snowHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( snowHash( i + vec2( 0.0, 1.0 ) ), snowHash( i + 1.0 ), f.x ), f.y );
}
`;
/** Snow changes colour and roughness before the light is added */
const snowCover = (amount: string) => /* glsl */ `
	if ( uSnow > 0.0 ) {
		vec3 snowN = transformNormalByInverseViewMatrix( normal, viewMatrix );
		float up = snowN.y;
		vec2 at = vRoomPos.xz;
		// small patches fade to their average far away, so nothing glitters
		float near = 1.0 - smoothstep( 0.08, 0.5, length( fwidth( at ) ) );
		float big = snowNoise( at * 0.23 ), mid = snowNoise( at * 0.9 + 7.0 );
		float small = mix( 0.5, snowNoise( at * 4.5 ) * 0.5 + snowNoise( at * 11.0 ) * 0.3 + snowNoise( at * 31.0 ) * 0.2, near );
		float snow = saturate( ${amount} );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.56, 0.60, 0.66 ) * ( 0.88 + 0.24 * small ), snow );
		roughnessFactor = mix( roughnessFactor, 0.92, snow );
		metalnessFactor *= 1.0 - snow;
	}`;
/** Everything that looks up */
const SNOW_FULL = 'smoothstep( 0.35, 0.75, up ) * ( 0.86 + 0.14 * mid )';
/** Walked on: trodden paths between heaps; the steps of the shop are swept */
const SNOW_TRODDEN =
  'smoothstep( 0.6, 0.9, up ) * smoothstep( 0.36, 0.60, big * 0.40 + mid * 0.30 + small * 0.40 ) * 0.94 * smoothstep( 0.8, 2.6, length( ( at - vec2( 0.85, 10.2 ) ) * vec2( 0.55, 0.8 ) ) )';
/** Roads are cleared: slush, and snow that the plough left along the kerbs */
const SNOW_ROAD = /* glsl */ `smoothstep( 0.6, 0.9, up ) * max(
			0.7 * smoothstep( 0.52, 0.72, big * 0.36 + mid * 0.22 + small * 0.50 ),
			0.9 * smoothstep( 0.35, 0.75, small * 0.5 + mid * 0.5 + 0.25 ) * ( 1.0 - smoothstep( 0.1, 0.75, abs( at.y - 27.6 ) ) )
		)`;

/** 1 while there is snow in the street */
const SNOW = { value: 0 };
/** 0 by day, 1 at night */
const NIGHT = { value: 0 };
/** 0 normal, 1 warm golden sunset */
const SUNSET = { value: 0 };
const pools = (lamps: Array<[number, number]>) =>
  lamps
    .map(([x, z]) => `		d = ( vRoomPos.xz - vec2( ${x.toFixed(1)}, ${z.toFixed(1)} ) ) / 4.6; warm += vec3( 1.0, 0.74, 0.46 ) * 2.4 * high * exp( - dot( d, d ) );`)
    .join('\n');
/** After closing: blue dusk, the light that falls out of the shop, and round pools under the street lamps. */
const nightLight = () => /* glsl */ `
	if ( uSunset > 0.0 ) {
		irradiance *= mix( vec3( 1.0 ), vec3( 1.24, 0.72, 0.44 ), uSunset );
	}
	if ( uNight > 0.0 ) {
		irradiance *= mix( vec3( 1.0 ), vec3( 0.17, 0.21, 0.32 ), uNight );
		vec2 d = ( vRoomPos.xz - vec2( - 0.4, 9.4 ) ) / vec2( 5.0, 2.6 );
		vec3 warm = vec3( 1.0, 0.86, 0.66 ) * 1.7 * exp( - dot( d, d ) ) * ( 1.0 - smoothstep( 2.6, 4.6, vRoomPos.y ) * 0.75 );
		float high = exp( - max( vRoomPos.y, 0.0 ) * 0.22 );
		if ( ( vRoomPos.x < 9.0 && vRoomPos.z > 80.0 ) || ( vRoomPos.x < - 92.0 && vRoomPos.z > 30.0 ) ) {
${pools(getShopAssets().data.street.lamps2)}
		} else {
${pools(getShopAssets().data.street.lamps)}
		}
		irradiance += uNight * warm;
	}`;
/** Some windows have a lamp on after dark: cells is the number of rooms in the picture, from the part below the signs. */
const litWindows = (cells: string, from: string, glass = '0.02, 0.1', power = '0.9') => /* glsl */ `
	if ( uNight > 0.0 ) {
		vec2 cell = floor( vMapUv * ${cells} );
		float lamp = step( 0.58, fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) );
		float pane = smoothstep( ${glass}, diffuseColor.b - diffuseColor.r ) * ( 1.0 - smoothstep( 0.1, 0.2, diffuseColor.r ) ) * step( ${from}, vMapUv.y );
		totalEmissiveRadiance += uNight * lamp * pane * vec3( 1.0, 0.68, 0.34 ) * ${power} * ( 0.45 + 0.55 * fract( lamp * 7.0 + cell.x * 0.37 + cell.y * 0.61 ) );
	}`;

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
    if (o.outdoors) Object.assign(shader.uniforms, { uNight: NIGHT, uSunset: SUNSET, uSnow: SNOW });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoomPos;
varying vec3 vOwnPos;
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
	vOwnPos = transformed;
	${o.instanceLight ? 'vLight = aLight;' : ''}`
      );

    let light = o.streetLit ? THREE.ShaderChunk.lights_fragment_maps : LIGHT_CHUNK;
    if (o.instanceLight) {
      light = /* glsl */ `
	vec3 wn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
	vec3 w2 = wn * wn;
	// minus signs carry which way the piece looks, see bake_products in build_shop.py
	float face = vLight.z < 0.0 ? 1.0 : - 1.0;
	float side = abs( vLight.z );
	float baked = w2.y * ( wn.y > 0.0 ? vLight.x : vLight.w ) + w2.x * ( vLight.y < 0.0 || wn.x * face > 0.0 ? abs( vLight.y ) : side * 0.5 ) + w2.z * side;
	baked -= max( baked - 0.9, 0.0 ) * 0.6; // packs right under a lamp keep their print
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

    const { snow } = o;
    if (o.outdoors) {
      // customers in the hall stand under its lamps
      if (o.peopleNormals) light += '\n\tif ( vRoomPos.z < 8.4 && abs( vRoomPos.x + 0.9 ) < 5.2 && vRoomPos.z > - 8.6 ) iblIrradiance = iblIrradiance * 1.5 + 0.9;';
      if (o.streetLit) {
        light += '\n\tiblIrradiance *= mix( vec3( 1.0 ), vec3( 1.20, 0.74, 0.48 ), uSunset );';
        light += '\n\tiblIrradiance *= mix( vec3( 1.0 ), vec3( 0.17, 0.21, 0.32 ), uNight );';
      }
      // a summer day: brighter than the hall, with soft light in the shade
      else if (!o.reflectionOnly) {
        // in winter thin clouds take the edge off the shadows
        light += '\n\tirradiance = mix( irradiance * 1.45 + vec3( 0.50, 0.55, 0.62 ), irradiance * 1.05 + vec3( 1.05, 1.12, 1.24 ), uSnow );';
      }
      light += nightLight();
      light += o.streetEnv ? '\n\tradiance *= mix( 1.0, 0.12, uNight );' : '\n\tradiance = vec3( 0.0 );';
    }
    const pars = `${PARS}${o.outdoors ? 'uniform float uNight, uSunset, uSnow;\n' : ''}${snow ? SNOW_PARS : ''}`;

    let f = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${pars}${o.instanceLight ? 'varying vec4 vLight;\n' : ''}${o.pars ?? ''}`)
      .replace('#include <envmap_physical_pars_fragment>', o.streetEnv ? THREE.ShaderChunk.envmap_physical_pars_fragment : ENV_CHUNK)
      .replace('#include <lights_physical_fragment>', `${snow ? snowCover(snow) : ''}\n#include <lights_physical_fragment>\n${CALM_GLINTS}`)
      .replace('#include <lights_fragment_maps>', light + (o.specular ?? ''));
    if (o.color) f = f.replace('#include <map_fragment>', `#include <map_fragment>\n${o.color}`);
    if (o.emissive) f = f.replace('#include <emissivemap_fragment>', o.emissive);
    if (o.peopleNormals) {
      f = f.replace('#include <normal_fragment_maps>', NORMAL_CHUNK);
      if (o.color) f = f.replace('#include <color_fragment>', '');
    }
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
  /** The same glass seen from the street: it mirrors the sky and the houses */
  glassStreet: THREE.Material;
  glassHover: THREE.Material;
  lid: THREE.Material;
  lidHover: THREE.Material;
  /** Products on the shelf (light per piece) and products in the hand, cart or on the belt. */
  productShelf(model: string): THREE.Material;
  productLoose(model: string): THREE.Material;
  /** Lit letters of the sign and the department names */
  letter: THREE.Material;
  /** The sky */
  backdrop: THREE.Material;
  /** Cars, trees and other things of the street that are copied many times */
  street(name: string): THREE.Material;
  carShadow: THREE.Material;
}

const PLAIN: Record<string, { color: string; roughness: number; metalness?: number }> = {
  black: { color: '#26282b', roughness: 0.42 },
  dark: { color: '#33373c', roughness: 0.55 },
  rail: { color: '#76839a', roughness: 0.38 },
  steel: { color: '#b4b9be', roughness: 0.3 },
  panel: { color: '#b0ada7', roughness: 0.6 },
  blue: { color: '#466884', roughness: 0.5 },
  white: { color: '#e8e8e4', roughness: 0.5 },
  cream: { color: '#e2d6be', roughness: 0.55 },
  band: { color: '#1c62a8', roughness: 0.35 },
  mirror: { color: '#7d99ab', roughness: 0.06, metalness: 0.85 },
  marking: { color: '#e6e6e0', roughness: 0.8 },
  red: { color: '#b01a22', roughness: 0.45 },
  snow: { color: '#e2e8f0', roughness: 0.9 },
  yellow: { color: '#e8b824', roughness: 0.4 },
  iron: { color: '#2a2c30', roughness: 0.6 },
  charcoal: { color: '#33363c', roughness: 0.5 },
  silver: { color: '#c3c7ca', roughness: 0.24, metalness: 0.35 },
  tile: { color: '#ced6de', roughness: 0.22 },
  greenglass: { color: '#4d9a7c', roughness: 0.12 },
  brass: { color: '#a98e64', roughness: 0.35, metalness: 0.4 },
  taupe: { color: '#605c58', roughness: 0.5 },
  navy: { color: '#1a2c5c', roughness: 0.4 },
  mint: { color: '#96ceb2', roughness: 0.4 },
  redboard: { color: '#ce342c', roughness: 0.5 },
  greenboard: { color: '#3ca83e', roughness: 0.5 },
  blueboard: { color: '#2860b0', roughness: 0.5 },
  cord: { color: '#265cbe', roughness: 0.6 },
  redlamp: { color: '#dc1e18', roughness: 0.3 }
};

/** Cars and tree trunks: colour, roughness, metalness. They are lit by the picture of the street. */
const STREET: Record<string, [string, number, number?]> = {
  paint: ['#ffffff', 0.45],
  black: ['#17181a', 0.6],
  carglass: ['#10161b', 0.06],
  lamp: ['#e9edf0', 0.12, 0.3],
  tail: ['#a01216', 0.2],
  white: ['#f2f2ee', 0.5],
  tyre: ['#1b1b1d', 0.95],
  rim: ['#b9bdc1', 0.3, 0.6],
  bark: ['#6b5744', 1],
  steelbed: ['#b4601f', 0.55],
  signal: ['#2a1a06', 0.5],
  led: ['#f2f7ff', 0.2],
  tailled: ['#c01a14', 0.25],
  carbon: ['#1c1d20', 0.32],
  stripe: ['#f2f2ee', 0.4],
  caliper: ['#b8241c', 0.4],
  livery: ['#ffffff', 0.5],
  f_iron: ['#34383d', 0.55],
  f_wood: ['#b07c48', 0.7],
  f_red: ['#c8262c', 0.5],
  f_blue: ['#2763b4', 0.45],
  f_yellow: ['#f0b92c', 0.5],
  f_green: ['#3a8848', 0.55],
  f_stone: ['#cdc7ba', 0.8],
  f_leaf: ['#4c7c34', 0.8],
  f_pink: ['#e0648f', 0.6],
  f_water: ['#3f8aa6', 0.04],
  f_white: ['#f3f2ed', 0.5],
  f_pane: ['#9fb8c4', 0.08],
  person: ['#ffffff', 0.75],
  trousers: ['#ffffff', 0.8]
};

const WATER = /* glsl */ `
	{
		vec3 r = reflect( - normalize( cameraPosition - vRoomPos ), vec3( 0.0, 1.0, 0.0 ) );
		radiance = mix( vec3( 0.78, 0.86, 0.92 ), vec3( 0.26, 0.46, 0.74 ), smoothstep( 0.0, 0.6, r.y ) ) * mix( 1.0, 0.1, uNight ) * mix( 1.0, 0.3, uSnow );
	}`;
/** A thin layer on roofs and bonnets. It follows the car, so it is laid out in the car's own measures. */
const DUSTING = 'smoothstep( 0.72, 0.95, up ) * smoothstep( 0.30, 0.62, snowNoise( vOwnPos.xz * 2.1 ) * 0.6 + snowNoise( vOwnPos.xz * 7.0 ) * 0.4 ) * 0.8';
const SNOW_ON: Record<string, string> = {
  paint: DUSTING,
  black: DUSTING,
  white: DUSTING,
  livery: DUSTING,
  steelbed: DUSTING,
  // the wind blows it on one side of the trunks
  bark: 'max( smoothstep( 0.1, 0.6, up ), 0.75 * smoothstep( 0.35, 0.8, dot( snowN, vec3( - 0.8, 0.1, 0.6 ) ) ) * smoothstep( 0.25, 0.6, snowNoise( vec2( vOwnPos.x + vOwnPos.z, vOwnPos.y ) * 6.0 ) ) )'
};

/** The colour of a jacket goes on the cloth only: hands, faces and shoes keep theirs */
const CLOTH = '\n\tdiffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, texture2D( normalMap, vNormalMapUv ).b );';
/** Lamps of vehicles; brighter in the evening */
const GLOW: Record<string, string> = {
  signal: '\n\ttotalEmissiveRadiance += vec3( 1.0, 0.52, 0.08 ) * 1.4;',
  led: '\n\ttotalEmissiveRadiance += vec3( 0.9, 0.96, 1.0 ) * mix( 1.1, 2.6, uNight );',
  tailled: '\n\ttotalEmissiveRadiance += vec3( 1.0, 0.04, 0.02 ) * mix( 0.5, 1.5, uNight );',
  lamp: '\n\ttotalEmissiveRadiance += vec3( 1.0, 0.93, 0.8 ) * uNight * 1.6;',
  tail: '\n\ttotalEmissiveRadiance += vec3( 1.0, 0.03, 0.02 ) * uNight * 0.7;'
};
/** The heads of the street lamps */
const LAMP_HEAD = '\n\ttotalEmissiveRadiance += uNight * vec3( 1.0, 0.78, 0.48 ) * 3.0;';

let cached: ShopMaterials | null = null;

export function getShopMaterials(): ShopMaterials {
  if (cached) return cached;
  const { tex, data, customTex } = getShopAssets();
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

  const glass = (blend: string, calm?: string, street = false) =>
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
      street ? { reflectionOnly: true, outdoors: true, streetEnv: true } : { reflectionOnly: true, specular: calm }
    );

  const sheetOf = new Map(data.products.map((p) => [p.key, p.sheet]));
  const sheet = (model: string): ProductSheet => sheetOf.get(model) ?? 'products';
  /** Street surfaces with their own picture */
  const PICTURES: Record<string, TextureName> = {
    pavement: 'pavement',
    granite: 'granite',
    asphalt: 'asphalt',
    sand: 'asphalt',
    grass: 'grass',
    hedge: 'grass',
    awning: 'awning',
    shopfronts: 'shopfronts',
    facade_a: 'facade',
    facade_b: 'facade',
    facade_c: 'facade',
    tower_a: 'tower_a',
    tower_b: 'tower_b'
  };
  const TINT: Record<string, string> = { facade_a: '#f4eadb', facade_b: '#eccfae', facade_c: '#cfdbe0', pavement: '#e4e0d8', sand: '#ffe9bf', hedge: '#8fa877' };
  /** Tiled pictures inside the shop: texture, tint, roughness */
  const TILES: Record<string, [TextureName, string, number]> = {
    pine: ['wood', '#ffdfb0', 0.6],
    wicker: ['wicker', '#ffffff', 0.7],
    ornament: ['ornament', '#ffffff', 0.25],
    concrete: ['concrete', '#f4f2ee', 0.75],
    subway: ['subway', '#ffffff', 0.2]
  };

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
        if (name === 'glow') return new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.3, 1.34) });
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
        if (map === 'outside' || map === 'street' || map === 'city' || map === 'district') {
          return patch(
            new THREE.MeshStandardMaterial({
              ...(PICTURES[name] ? { map: tex[PICTURES[name]], color: TINT[name] ?? '#ffffff', roughness: 0.9 } : PLAIN[name]),
              // lies a hair above the asphalt: far away it must still win
              ...(name === 'marking' ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 } : {}),
              ...lightMap(map)
            }),
            {
              outdoors: true,
              streetEnv: name === 'mirror',
              snow: name === 'asphalt' || name === 'marking' ? SNOW_ROAD : name === 'pavement' || name === 'granite' ? SNOW_TRODDEN : name === 'mirror' ? undefined : SNOW_FULL,
              emissive: name === 'tower_a'
                ? litWindows('vec2( 4.0 )', '-99.0', '0.085, 0.11', '0.55')
                : name.startsWith('facade') || name === 'tower_b'
                ? litWindows('vec2( 4.0 )', '-99.0')
                : name === 'shopfronts'
                  ? litWindows('vec2( 6.0, 1.0 )', '0.27')
                  : (map === 'street' || map === 'district') && name === 'dark'
                    ? LAMP_HEAD
                    : undefined
            }
          );
        }
        return patch(
          new THREE.MeshStandardMaterial({
            ...(TILES[name] ? { map: tex[TILES[name][0]], color: TILES[name][1], roughness: TILES[name][2] } : PLAIN[name]),
            // thin joints between the wall panels: too dark a line would crawl at a distance
            ...(map === 'walls' && name === 'dark' ? { color: '#807d78' } : {}),
            ...lightMap(map)
          })
        );
      }),
    unbaked: (name) =>
      memo(
        `plain-${name}`,
        () => new THREE.MeshStandardMaterial({ ...PLAIN[name], ...(name === 'steel' ? { color: '#aab0b7', metalness: 0.75, roughness: 0.32 } : {}) })
      ),
    glass: glass('#3a3d3d'),
    glassStreet: glass('#3a3d3d', undefined, true),
    glassHover: glass('#6b7478'),
    // lids lie flat under the ceiling bars: without a limit the bars would hide what is inside
    lid: glass('#3a3d3d', '\n\tradiance = min( radiance, vec3( 1.0 ) );'),
    lidHover: glass('#6b7478', '\n\tradiance = min( radiance, vec3( 1.0 ) );'),
    productShelf: (model) => {
      const own = customTex.get(model);
      if (own) return memo(`shelf-${model}`, () => patch(new THREE.MeshStandardMaterial({ map: own, roughness: 0.5 }), { instanceLight: true }));
      return memo(`shelf-${sheet(model)}`, () =>
        patch(
          new THREE.MeshStandardMaterial({
            map: tex[sheet(model)],
            normalMap: tex[`${sheet(model)}_nr`],
            normalScale: flip(0.8),
            roughness: 1
          }),
          { instanceLight: true, packedNormalRoughness: true }
        )
      );
    },
    // hand, cart and belt: no baked light, lit by the captured room
    productLoose: (model) => {
      const own = customTex.get(model);
      return memo(`loose-${own ? model : sheet(model)}`, () => new THREE.MeshStandardMaterial({ map: own ?? tex[sheet(model)], roughness: 0.45 }));
    },
    letter: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.46, 1.38) }),
    // endlessly far: drawn first and never in front of anything
    backdrop: wintry(
      new THREE.MeshBasicMaterial({ map: tex.backdrop, depthWrite: false }),
      'float grey = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( grey ), vec3( 0.66, 0.71, 0.78 ) * diffuse, 0.6 ), 0.72 );'
    ),
    street: (name) =>
      memo(`town-${name}`, () => {
        if (name === 'leaves') {
          return wintry(
            new THREE.MeshBasicMaterial({
              map: tex.leaves,
              vertexColors: true,
              alphaTest: 0.42,
              alphaToCoverage: true,
              side: THREE.DoubleSide
            }),
            // hoarfrost: white where the leaf was light, blue-grey inside the crown
            'float lit = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) / max( dot( diffuse, vec3( 0.3, 0.6, 0.1 ) ), 0.01 );\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.87, 0.96 ) * diffuse * ( 0.22 + 0.85 * sqrt( saturate( lit * 2.2 ) ) ), 0.84 );'
          );
        }
        const [color, roughness, metalness = 0] = STREET[name];
        const look: THREE.MeshStandardMaterialParameters = { color, roughness, metalness };
        if (name === 'livery') look.map = getBoardTexture('furgon');
        if (name === 'person' || name === 'trousers') {
          Object.assign(look, { map: tex.people, normalMap: tex.people_nr, normalScale: flip(0.9) });
        }

        // no light gets between a car and the road
        const car = !name.startsWith('f_') && !['bark', 'person', 'trousers'].includes(name);
        const under = '\n\tdiffuseColor.rgb *= mix( 0.25, 1.0, smoothstep( - 0.40, 0.25, vRoomPos.y ) );';
        return patch(
          name === 'paint'
            ? new THREE.MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.04 })
            : new THREE.MeshStandardMaterial(look),
          {
            outdoors: true,
            streetEnv: true,
            streetLit: true,
            color: name === 'person' ? CLOTH : car ? under : undefined,
            emissive: GLOW[name],
            snow: name.startsWith('f_') ? (name === 'f_water' ? '0.8 + 0.2 * small' : SNOW_FULL) : SNOW_ON[name],
            // the reflection map was taken before the shop: water shows the sky instead
            specular: name === 'f_water' ? WATER : undefined,
            peopleNormals: name === 'person' || name === 'trousers'
          }
        );
      }),
    carShadow: new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false })
  };
  applyNight();
  return cached;
}

/** Another colour in winter, for materials without light */
function wintry(m: THREE.MeshBasicMaterial, color: string): THREE.MeshBasicMaterial {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnow = SNOW;
    s.fragmentShader = `uniform float uSnow;\n${s.fragmentShader}`.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n\tif ( uSnow > 0.0 ) { ${color} }`);
  };
  m.customProgramCacheKey = () => color;
  return m;
}

/** A dark rounded patch that fades out, for the cars that move */
function softShadow(): THREE.Texture {
  const n = 128;
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = Math.abs((x + 0.5) / n - 0.5) * 2;
      const v = Math.abs((y + 0.5) / n - 0.5) * 2;
      const a = Math.max(0, 1 - Math.hypot(Math.max(u - 0.7, 0) / 0.3, Math.max(v - 0.45, 0) / 0.55));
      px[(y * n + x) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
  }
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Continuous outdoor sky & lighting mood: night 0..1, sunset 0..1 */
export function setSkyMood(night: number, sunset = 0): void {
  NIGHT.value = Math.max(0, Math.min(1, night));
  SUNSET.value = Math.max(0, Math.min(1, sunset));
  applyNight();
}

/** Day or evening look of everything outside; the hall stays as it is. */
export function setNight(night: boolean): void {
  setSkyMood(night ? 1 : 0, 0);
}

/** Snow lies in the street and on the trees, or not */
export function setSnow(snow: boolean): void {
  SNOW.value = snow ? 1 : 0;
}

function applyNight(): void {
  if (!cached) return;
  const n = NIGHT.value;
  const s = SUNSET.value;
  const mix3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
  const blend = (
    day: [number, number, number],
    sunsetCol: [number, number, number],
    dusk: [number, number, number]
  ) => mix3(mix3(day, sunsetCol, s), dusk, n);

  (cached.backdrop as THREE.MeshBasicMaterial).color.setRGB(...blend([1.02, 1.02, 1.02], [1.14, 0.66, 0.44], [0.075, 0.11, 0.22]));
  (cached.street('leaves') as THREE.MeshBasicMaterial).color.setRGB(...blend([1.25, 1.25, 1.2], [1.18, 0.78, 0.5], [0.17, 0.22, 0.26]));
  (cached.letter as THREE.MeshBasicMaterial).color.setRGB(...blend([1.35, 1.32, 1.26], [1.9, 1.75, 1.55], [2.6, 2.5, 2.3]));
  cached.carShadow.opacity = 0.62 - 0.32 * n - 0.1 * s;
}

/** The picture of the street, taken once by EnvCapture. Cars, trunks and the shop window use it. */
export function setStreetEnv(env: THREE.Texture | null): void {
  if (!cached) return;
  const { street, baked, glassStreet } = cached;
  const users = [glassStreet, baked('mirror', 'outside'), ...Object.keys(STREET).map(street)];
  for (const m of users as THREE.MeshStandardMaterial[]) {
    m.envMap = env;
    m.needsUpdate = true;
  }
}

/** Runs `fn` with the LED bars at their real brightness. */
export function withCaptureLeds(fn: () => void): void {
  const { led } = getShopMaterials();
  led.color.setScalar(LED_CAPTURE);
  fn();
  led.color.setScalar(LED_DISPLAY);
}
