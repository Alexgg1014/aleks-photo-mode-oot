#version 450
// Alek's Photo Mode: lente. Gotas, distorsión y ojo de pez, nitidez, aberración cromática, tilt-shift, desenfoque
// radial y de movimiento, destello anamórfico, bloom y difusión, y lluvia. Es el primer efecto después del upscale:
// el color (grade.glsl) va detrás, como en el Photo Mode SA.
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    float chroma;      // 0 a 1
    float distortion;  // -1 a 1: positivo barril / ojo de pez, negativo cojín
    float bloom;       // 0 a 1
    float tiltshift;   // 0 a 1
    float tiltPos;     // 0 a 1: altura de la franja enfocada (0 arriba)
    float radial;      // 0 a 1
    float rain;        // 0 a 1
    float time;        // 0 a 1
    float sharpen;     // 0 a 1
    float motion;      // 0 a 1
    float motionAngle; // grados
    float flare;       // 0 a 1
    float drops;       // 0 a 1
    vec4 portrait;     // DoF de retrato, sin profundidad (cuando el de verdad no corre en esta PC): fuerza 0 a 1,
                       // centro de lo enfocado (x, y de 0 a 1) y su radio en altos de pantalla
} params;

const float GOLDEN = 2.39996323;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float hash(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
}

vec2 distort(vec2 p, float aspect) {
    float k = params.distortion;
    if (k == 0.0)
        return p;
    vec2 d = (p - 0.5) * vec2(aspect, 1.0);
    float r2 = dot(d, d);
    float rmax2 = 0.25 * (aspect * aspect + 1.0);
    float kk = k > 0.0 ? k * 0.9 : k * 0.35;
    float s = (1.0 + kk * r2 / rmax2);
    if (kk > 0.0)
        s /= (1.0 + kk);
    d *= s;
    return d / vec2(aspect, 1.0) + 0.5;
}

// Gotas de agua en la lente: cada una desvía lo que hay detrás (xy) y tiene un brillo en su borde (z).
vec3 drop(vec2 p, float aspect) {
    if (params.drops <= 0.0)
        return vec3(0.0);
    vec2 q = vec2(p.x * aspect, p.y) * 6.0;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash(id + 3.1);
    if (h > params.drops * 0.7)
        return vec3(0.0);
    vec2 centre = (vec2(hash(id + 1.7), hash(id + 5.3)) - 0.5) * 0.5;
    float r = 0.1 + 0.2 * hash(id + 9.1);
    vec2 d = f - centre;
    float l = length(d);
    if (l > r)
        return vec3(0.0);
    float k = 1.0 - l / r;
    vec2 off = -d / 6.0 * (0.6 + 0.8 * k) / vec2(aspect, 1.0);
    return vec3(off, smoothstep(0.75, 1.0, l / r) * 0.6);
}

vec3 fetch(vec2 p) {
    if (params.chroma <= 0.0)
        return texture(scene, p).rgb;
    vec2 off = (p - 0.5) * params.chroma * 0.014;
    return vec3(texture(scene, p + off).r, texture(scene, p).g, texture(scene, p - off).b);
}

float rainLayer(vec2 p, float scale, float seed, float density) {
    vec2 q = p * vec2(scale, scale * 0.22);
    q.x += q.y * 0.9;
    vec2 id = floor(q);
    vec2 f = fract(q);
    float h = hash(id + seed);
    if (h > density)
        return 0.0;
    float x = 0.15 + 0.7 * fract(h * 37.13);
    float w = 1.0 - smoothstep(0.0, 0.06, abs(f.x - x));
    float start = fract(h * 91.7 + params.time) * 0.5;
    float body = smoothstep(start, start + 0.15, f.y) * (1.0 - smoothstep(start + 0.35, start + 0.6, f.y));
    return w * body;
}

void main() {
    vec2 size = vec2(textureSize(scene, 0));
    vec2 px = 1.0 / size;
    float aspect = size.x / size.y;
    vec3 dr = drop(uv, aspect);
    vec2 p = distort(uv + dr.xy, aspect);

    vec3 c = fetch(p);

    if (params.sharpen > 0.0) {
        vec3 n = texture(scene, p + vec2(px.x, 0.0)).rgb + texture(scene, p - vec2(px.x, 0.0)).rgb +
                 texture(scene, p + vec2(0.0, px.y)).rgb + texture(scene, p - vec2(0.0, px.y)).rgb;
        c = max(c + (c - n * 0.25) * params.sharpen * 1.5, 0.0);
    }

    // Tilt-shift, desenfoque radial y de movimiento en una sola pasada de 16 muestras.
    float tilt = params.tiltshift * smoothstep(0.06, 0.38, abs(uv.y - params.tiltPos));
    float tiltR = tilt * 14.0;
    if (params.portrait.x > 0.0) {   // nítido alrededor del sujeto, borroso afuera; un poco más abajo (el cuerpo)
        vec2 dv = (uv - params.portrait.yz) * vec2(aspect, 1.0);
        dv.y = dv.y > 0.0 ? dv.y * 0.6 : dv.y;
        float k = smoothstep(params.portrait.w, params.portrait.w * 2.4, length(dv));
        tiltR = max(tiltR, k * params.portrait.x * 18.0);
    }
    float rad = params.radial * 0.07;
    float ang = radians(params.motionAngle);
    vec2 mot = vec2(cos(ang), sin(ang)) * params.motion * 0.035 * vec2(1.0 / aspect, 1.0);
    if (tiltR > 0.3 || rad > 0.0 || params.motion > 0.0) {
        vec3 sum = c;
        float n = 1.0;
        for (int i = 0; i < 16; i++) {
            float t = (float(i) + 0.5) / 16.0;
            float a = float(i) * GOLDEN;
            vec2 q = p + vec2(cos(a), sin(a)) * sqrt(t) * tiltR * px + (0.5 - p) * rad * t + mot * (t - 0.5);
            sum += texture(scene, q).rgb;
            n += 1.0;
        }
        c = sum / n;
        if (tilt > 0.0)
            c = mix(c, max(mix(vec3(luma(c)), c, 1.0 + 0.35 * params.tiltshift), 0.0), 0.6);
    }

    // Destello anamórfico: lo brillante deja una raya horizontal azulada.
    if (params.flare > 0.0) {
        vec3 streak = vec3(0.0);
        for (int i = -8; i <= 8; i++) {
            float t = float(i) / 8.0;
            vec3 s = texture(scene, p + vec2(t * 0.25, 0.0)).rgb;
            streak += max(s - 0.7, 0.0) * (1.0 - abs(t));
        }
        c += streak / 9.0 * vec3(0.45, 0.6, 1.0) * params.flare * 2.0;
    }

    if (params.bloom > 0.0) {
        vec3 glow = vec3(0.0);
        vec3 soft = vec3(0.0);
        float r = 0.025;
        for (int i = 0; i < 12; i++) {
            float t = (float(i) + 0.5) / 12.0;
            float a = float(i) * GOLDEN;
            vec3 s = texture(scene, p + vec2(cos(a) / aspect, sin(a)) * sqrt(t) * r).rgb;
            glow += max(s - 0.55, 0.0);
            soft += s;
        }
        glow /= 12.0;
        soft /= 12.0;
        c = mix(c, soft, params.bloom * 0.3) + glow * params.bloom * 1.6;
    }

    if (params.rain > 0.0) {
        vec2 rp = vec2(uv.x * aspect, uv.y);
        float s = rainLayer(rp, 60.0, 1.0, params.rain * 0.45) * 0.6 + rainLayer(rp, 28.0, 7.0, params.rain * 0.3);
        c = c * (1.0 - 0.18 * params.rain) + vec3(0.62, 0.66, 0.7) * s * 0.22 * (0.4 + 0.6 * params.rain);
    }

    c += vec3(dr.z) * 0.15;

    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0)
        c = vec3(0.0);

    color = vec4(max(c, 0.0), 1.0);
}
