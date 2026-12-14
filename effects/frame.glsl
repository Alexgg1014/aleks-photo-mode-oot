#version 450
// Alek's Photo Mode: formato (franjas de cine, cuadrado, vertical...) y marcos dibujados (Polaroid, película de 35 mm,
// videocámara, postal, camafeo, esquinas de álbum, bordes). Sí sale en la foto. Va al final, detrás de la lente.
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    vec4 frameColor;   // rgb lineal del "Color del borde"
    float aspect;      // ancho / alto del formato; 0 = pantalla completa
    float frame;       // el índice de la opción "frame"
    float vignette;    // 0 a 1, dentro de la foto
    float grain;       // 0 a 1, lo último de todo
    float time;        // 0 a 1, semilla del grano
} params;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float hash(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
}

// El rectángulo de la foto en uv (x, y, ancho, alto) según el formato.
vec4 pictureRect(vec2 size) {
    float a = size.x / size.y;
    float t = params.aspect;
    if (t <= 0.0 || abs(t - a) < 0.01)
        return vec4(0.0, 0.0, 1.0, 1.0);
    if (t < a) {
        float w = t / a;
        return vec4((1.0 - w) * 0.5, 0.0, w, 1.0);
    }
    float h = a / t;
    return vec4(0.0, (1.0 - h) * 0.5, 1.0, h);
}

// Una caja con esquinas redondeadas: < 0 adentro. p y b en las mismas unidades.
float roundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
    vec2 size = vec2(textureSize(scene, 0));
    vec3 c = texture(scene, uv).rgb;
    vec4 rect = pictureRect(size);
    vec2 lp = (uv - rect.xy) / rect.zw;                    // 0 a 1 dentro de la foto
    if (lp.x < 0.0 || lp.x > 1.0 || lp.y < 0.0 || lp.y > 1.0) {
        color = vec4(0.0, 0.0, 0.0, 1.0);                  // franjas del formato
        return;
    }
    // Viñeta y grano de la foto (antes del marco, para que el marco quede limpio)
    vec2 vd = lp - 0.5;
    c *= 1.0 - params.vignette * smoothstep(0.15, 0.75, dot(vd, vd) * 2.0);
    if (params.grain > 0.0) {
        float n = hash(gl_FragCoord.xy + params.time * 1013.0) - 0.5;
        float g = sqrt(max(luma(c), 0.0));
        c *= 1.0 + n * params.grain * 0.35 * (1.0 - g * 0.5);
    }
    vec2 rp = rect.zw * size;                              // la foto en píxeles
    float sh = min(rp.x, rp.y);
    vec2 u = lp * rp / sh;                                 // en unidades del lado corto
    vec2 ext = rp / sh;                                    // el tamaño de la foto en esas unidades
    float dl = u.x, dr = ext.x - u.x, dt = u.y, db = ext.y - u.y;
    float edge = min(min(dl, dr), min(dt, db));
    float aa = 1.5 / sh;                                   // un píxel y medio, para bordes suaves
    int f = int(params.frame + 0.5);
    vec3 fc = params.frameColor.rgb;
    float grain = (hash(floor(uv * size)) - 0.5) * 0.03;

    if (f == 1) {                                          // Polaroid: abajo más ancho
        vec3 paper = vec3(0.86, 0.85, 0.80) + grain;
        float inside = smoothstep(0.0, aa, min(min(dl, dr) - 0.05, min(dt - 0.05, db - 0.2)));
        c = mix(paper, c, inside);
        c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.012, min(min(dl, dr) - 0.05, min(dt - 0.05, db - 0.2)))) * inside;
    } else if (f == 2 || f == 3 || f == 9) {               // bordes lisos: blanco, negro o de color
        vec3 bc = f == 2 ? vec3(0.9) : (f == 3 ? vec3(0.0) : fc);
        c = mix(bc, c, smoothstep(0.0, aa, edge - 0.035));
    } else if (f == 4) {                                   // película de 35 mm: franjas con perforaciones
        float band = 0.11;
        bool inBand = dt < band || db < band;
        if (inBand) {
            vec3 film = vec3(0.025, 0.02, 0.015) + grain * 0.5;
            float by = dt < band ? dt : db;
            float cell = 0.075;
            float cx = mod(u.x, cell) - cell * 0.5;
            float hole = roundBox(vec2(cx, by - band * 0.5), vec2(cell * 0.28, band * 0.22), 0.008);
            c = mix(vec3(0.75, 0.72, 0.62), film, smoothstep(-aa, aa, hole));
        }
        c = mix(vec3(0.02), c, smoothstep(0.0, aa, min(dl, dr) - 0.012));
    } else if (f == 5) {                                   // videocámara: esquinas, punto rojo y batería
        float m = 0.06, len = 0.09, th = 0.006;
        vec2 q = vec2(min(dl, dr), min(dt, db));
        float corner = (q.x > m - th && q.x < m + th && q.y > m - th && q.y < m + len) ||
                       (q.y > m - th && q.y < m + th && q.x > m - th && q.x < m + len) ? 1.0 : 0.0;
        c = mix(c, vec3(0.95), corner);
        float dot1 = length(u - vec2(m + 0.04, m + 0.04)) - 0.018;
        c = mix(vec3(0.85, 0.05, 0.04), c, smoothstep(-aa, aa, dot1));
        float bat = roundBox(u - vec2(ext.x - m - 0.07, m + 0.04), vec2(0.045, 0.02), 0.004);
        float batIn = roundBox(u - vec2(ext.x - m - 0.077, m + 0.04), vec2(0.032, 0.011), 0.002);
        c = mix(vec3(0.95), c, smoothstep(-aa, aa, abs(bat) - 0.003));
        c = mix(vec3(0.95), c, smoothstep(-aa, aa, batIn));
        float crs = min(abs(u.x - ext.x * 0.5), abs(u.y - ext.y * 0.5));
        float near = max(abs(u.x - ext.x * 0.5), abs(u.y - ext.y * 0.5));
        c = mix(c, vec3(0.95), (1.0 - smoothstep(0.0, 0.003, crs)) * (1.0 - step(0.03, near)));
    } else if (f == 6) {                                   // postal: borde blanco, línea punteada y estampilla
        vec3 paper = vec3(0.88, 0.85, 0.77) + grain;
        c = mix(paper, c, smoothstep(0.0, aa, edge - 0.05));
        float dash = step(0.5, fract((dl < 0.03 || dr < 0.03 ? u.y : u.x) * 40.0));
        float ring = abs(edge - 0.028);
        c = mix(c, fc * 0.6, (1.0 - smoothstep(0.0, 0.0025, ring)) * dash);
        vec2 sc = vec2(ext.x - 0.17, 0.17);
        vec2 d = abs(u - sc);
        float stamp = max(d.x, d.y) - 0.09;
        float perf = length(fract((u - sc) * 33.0) - 0.5) - 0.28;
        float body = stamp < -0.012 ? 1.0 : 0.0;
        float teeth = stamp < 0.0 && perf > 0.0 ? 1.0 : 0.0;
        vec3 stampC = mix(vec3(0.92, 0.9, 0.84), fc, step(stamp, -0.022));
        c = mix(c, stampC, max(body, teeth));
    } else if (f == 7) {                                   // camafeo: óvalo sobre papel del color del borde
        vec2 e = (u - ext * 0.5) / (ext * 0.5 * vec2(0.78, 0.86));
        float r = length(e);
        vec3 paper = fc * 0.55 + grain;
        c = mix(c, paper, smoothstep(0.96, 1.0, r));
        c = mix(c, fc, (1.0 - smoothstep(0.0, 0.02, abs(r - 1.02))) * 0.9);
    } else if (f == 8) {                                   // esquinas de álbum
        vec3 album = vec3(0.09, 0.08, 0.075) + grain;
        c = mix(album, c, smoothstep(0.0, aa, edge - 0.035));
        vec2 q = vec2(min(dl, dr), min(dt, db));
        float tri = q.x + q.y - 0.16;
        c = mix(fc * 0.8, c, smoothstep(-aa, aa, tri));
    } else if (f == 10) {                                  // círculo de ojo de pez: negro fuera del círculo
        float r = length(u - ext * 0.5) - min(ext.x, ext.y) * 0.5;
        c = mix(c, vec3(0.0), smoothstep(-aa * 2.0, aa, r));
    }

    color = vec4(max(c, 0.0), 1.0);
}
