#version 450
// Alek's Photo Mode: color. Ambiente (hora y clima simulados), exposición, contraste, gamma, saturación, temperatura,
// tinte, altas luces y sombras, split toning, aislar color y los 22 filtros. En el orden del Photo Mode SA.
// La viñeta y el grano van al final, en frame.glsl. Plantilla de efectos de Longshot (docs/modding/gfx.md).
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    float mode;        // el filtro: el índice de la opción "filter" de mod.toml
    float strength;    // 0 a 1
    float exposure;    // -1 a 1 (±2 EV)
    float contrast;    // -1 a 1
    float saturation;  // -1 a 1
    float temperature; // -1 a 1
    float tint;        // -1 a 1
    float ambient;     // el índice de la opción "ambient"
    float ambientStr;  // 0 a 1
    float gamma;       // -1 a 1
    float highlights;  // -1 a 1
    float shadows;     // -1 a 1
    float split;       // el índice de la opción "split"
    float splitAmt;    // 0 a 1
    float isolate;     // el índice de la opción "isolate"
} params;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 applyContrast(vec3 c, float k) {
    vec3 g = sqrt(max(c, 0.0));
    g = max((g - 0.5) * k + 0.5, 0.0);
    return g * g;
}

vec3 saturate3(vec3 c, float s) { return max(mix(vec3(luma(c)), c, s), 0.0); }

vec3 splitTone(vec3 c, vec3 shadows, vec3 highlights) {
    float y = sqrt(max(luma(c), 0.0));
    return c * mix(shadows, highlights, smoothstep(0.15, 0.85, y));
}

// Tono de 0 a 360 y saturación de 0 a 1 de un color (en raíz, más parecido a lo que se ve).
vec2 hueSat(vec3 c) {
    vec3 g = sqrt(max(c, 0.0));
    float mx = max(g.r, max(g.g, g.b));
    float mn = min(g.r, min(g.g, g.b));
    float d = mx - mn;
    if (d < 1e-5)
        return vec2(0.0, 0.0);
    float h;
    if (mx == g.r) h = mod((g.g - g.b) / d, 6.0);
    else if (mx == g.g) h = (g.b - g.r) / d + 2.0;
    else h = (g.r - g.g) / d + 4.0;
    return vec2(h * 60.0, d / max(mx, 1e-5));
}

vec3 posterize(vec3 c, float steps) {
    vec3 g = sqrt(max(c, 0.0));
    g = floor(g * steps + 0.5) / steps;
    return g * g;
}

vec3 ambientLook(vec3 c, int a, vec2 p) {
    if (a == 1)                                     // mañana: fresco, claro, poco contraste
        return applyContrast(splitTone(c * 1.12, vec3(0.92, 0.98, 1.08), vec3(1.04, 1.03, 0.98)), 0.92);
    if (a == 2) {                                   // hora dorada: cálido, saturado, luz baja de lado
        vec3 g = splitTone(c, vec3(0.95, 0.85, 0.80), vec3(1.25, 1.02, 0.70));
        g *= 1.0 + 0.25 * (1.0 - p.y);
        return applyContrast(saturate3(g, 1.18), 1.08);
    }
    if (a == 3) {                                   // atardecer: naranja y magenta, más oscuro
        vec3 g = splitTone(c * 0.85, vec3(0.85, 0.72, 1.00), vec3(1.35, 0.88, 0.62));
        g += vec3(0.05, 0.015, 0.03) * (1.0 - smoothstep(0.0, 0.6, p.y));
        return applyContrast(g, 1.06);
    }
    if (a == 4) {                                   // noche americana: azul y oscuro; lo muy brillante se queda
        float y = luma(c);
        vec3 g = mix(vec3(y), c, 0.35) * vec3(0.55, 0.72, 1.15) * 0.45;
        g += c * smoothstep(0.55, 1.0, y) * 0.6;
        return applyContrast(g, 1.12);
    }
    if (a == 5)                                     // nublado: gris, plano, frío
        return applyContrast(saturate3(c, 0.6) * vec3(0.95, 0.98, 1.04), 0.85) * 0.92 + vec3(0.02);
    if (a == 6) {                                   // tormenta: oscuro, verde grisáceo, dramático
        vec3 g = saturate3(c, 0.45) * vec3(0.86, 0.95, 0.92) * 0.7;
        g *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.55, p.y));
        return applyContrast(g, 1.25);
    }
    return c;
}

vec3 filterLook(vec3 c, int m, vec2 p) {
    float y = luma(c);
    vec2 px = 1.0 / vec2(textureSize(scene, 0));
    if (m == 1) return vec3(y);
    if (m == 2) return y * vec3(1.07, 0.74, 0.43) * 1.15;
    if (m == 3) return c * vec3(1.12, 1.0, 0.82);
    if (m == 4) return c * vec3(0.85, 0.97, 1.15);
    if (m == 5) {                                   // vintage
        vec3 v = mix(c, vec3(y), 0.35) * vec3(1.06, 1.0, 0.82);
        return v * 0.88 + vec3(0.035, 0.03, 0.025);
    }
    if (m == 6) return applyContrast(vec3(y), 1.45);                 // noir
    if (m == 7) return applyContrast(saturate3(c, 1.45), 1.12);      // vívido
    if (m == 8) {                                   // Polaroid
        vec3 v = splitTone(saturate3(c, 0.85), vec3(0.86, 1.02, 1.08), vec3(1.10, 1.03, 0.86));
        return applyContrast(v, 0.88) * 0.9 + vec3(0.045, 0.05, 0.05);
    }
    if (m == 9) {                                   // videocámara de los 90
        vec3 s = c;
        s.r = texture(scene, p + vec2(3.0, 0.0) * px).r;
        s.b = texture(scene, p - vec2(2.0, 0.0) * px).b;
        s = saturate3(s, 0.8) * vec3(0.96, 1.04, 0.94);
        float line = 0.9 + 0.1 * sin(gl_FragCoord.y * 3.14159);
        return applyContrast(s * line, 0.9) + vec3(0.02, 0.025, 0.02);
    }
    if (m == 10) {                                  // placa húmeda (colodión)
        float b = dot(c, vec3(0.05, 0.25, 0.70));
        vec3 v = applyContrast(vec3(b), 1.5) * vec3(0.95, 0.98, 1.02);
        float edge = smoothstep(0.25, 0.75, length((p - 0.5) * vec2(1.2, 1.0)) * 1.4);
        return v * (1.0 - 0.55 * edge);
    }
    if (m == 11) {                                  // daguerrotipo
        vec3 v = vec3(y) * vec3(1.02, 0.94, 0.80);
        v = applyContrast(v, 0.8) * 0.92 + vec3(0.04, 0.035, 0.03);
        float edge = smoothstep(0.3, 0.8, length((p - 0.5) * vec2(1.25, 1.0)) * 1.45);
        return mix(v, v * vec3(0.55, 0.45, 0.6), edge);
    }
    if (m == 12) {                                  // cine: sombras azul petróleo, piel naranja
        vec3 v = splitTone(c, vec3(0.80, 0.98, 1.12), vec3(1.15, 1.0, 0.82));
        return applyContrast(saturate3(v, 1.1), 1.1);
    }
    if (m == 13) return saturate3(c, 0.55) * 0.82 + vec3(0.06);      // desvaído
    if (m == 14) return applyContrast(mix(c, vec3(y), 0.55), 1.35);  // bleach bypass
    if (m == 15) {                                  // VHS: color corrido, magenta, líneas que tiemblan
        float wob = sin(p.y * 220.0) * 1.5;
        vec3 s;
        s.r = texture(scene, p + vec2(4.0 + wob, 0.0) * px).r;
        s.g = texture(scene, p + vec2(wob * 0.5, 0.0) * px).g;
        s.b = texture(scene, p - vec2(3.0 - wob, 0.0) * px).b;
        s = saturate3(s, 0.75) * vec3(1.05, 0.95, 1.05);
        float line = 0.88 + 0.12 * step(0.5, fract(gl_FragCoord.y * 0.5));
        return applyContrast(s * line, 0.85) + vec3(0.03, 0.01, 0.035);
    }
    if (m == 16) {                                  // atardecer pastel: lavado, rosa y durazno
        vec3 v = splitTone(saturate3(c, 0.7), vec3(1.05, 0.9, 1.1), vec3(1.12, 0.98, 0.9));
        return applyContrast(v, 0.8) * 0.85 + vec3(0.07, 0.05, 0.06);
    }
    if (m == 17) {                                  // infrarrojo (Aerochrome): lo verde se pone rojo
        vec3 v = vec3(c.g * 1.25 + c.r * 0.1, c.r * 0.9, c.b * 0.95);
        return applyContrast(v, 1.1);
    }
    if (m == 18) {                                  // proceso cruzado: verdes y amarillos, sombras azules
        vec3 g = sqrt(max(c, 0.0));
        g.r = smoothstep(0.05, 0.95, g.r);
        g.g = mix(g.g, smoothstep(0.0, 1.0, g.g), 0.5) * 1.05;
        g.b = g.b * 0.7 + 0.12;
        return g * g;
    }
    if (m == 19) {                                  // Technicolor de tres tiras
        vec3 t = vec3(c.r - (c.g + c.b) * 0.5, c.g - (c.r + c.b) * 0.5, c.b - (c.r + c.g) * 0.5);
        return max(c + t * 0.6, 0.0);
    }
    if (m == 20) {                                  // cómic: tinta, colores planos y trama de puntos en las sombras
        // Se suaviza con 9 muestras (borra el detalle fino de las texturas), la luz se corta en 3 bandas sin tocar el
        // tono, la tinta sale de un Sobel sobre la luz suavizada, y las sombras llevan puntos en una rejilla a 45°.
        vec2 size = vec2(textureSize(scene, 0));
        float sc = size.y / 1080.0;
        float k = max(1.0, floor(2.0 * sc + 0.5));
        vec2 o = px * k;
        vec3 b = vec3(0.0);
        float t[9];
        for (int j = 0; j < 9; j++) {
            vec3 s = texture(scene, p + vec2(float(j % 3 - 1), float(j / 3 - 1)) * o).rgb;
            b += s;
            t[j] = sqrt(max(luma(s), 0.0));
        }
        b /= 9.0;
        b *= luma(c) / max(luma(texture(scene, p).rgb), 1e-4);   // lo que ya hizo el ajuste de color
        float gx = (t[2] + 2.0 * t[5] + t[8]) - (t[0] + 2.0 * t[3] + t[6]);
        float gy = (t[6] + 2.0 * t[7] + t[8]) - (t[0] + 2.0 * t[1] + t[2]);
        float ink = smoothstep(0.16, 0.34, length(vec2(gx, gy)));
        vec3 g = saturate3(sqrt(max(b, 0.0)), 1.45);            // en gamma, como se ve
        float l = max(luma(g), 1e-4);
        float f = l * 3.0;
        float lq = clamp((floor(f) + smoothstep(0.45, 0.55, fract(f)) + 0.8) / 3.0, 0.12, 1.15);
        g = clamp(g * (lq / l), 0.0, 1.0);
        // Trama: el punto crece cuanto más oscuro (solo debajo de 0.30)
        vec2 q = p * size;
        float cell = 6.0 * sc * 1.4142;
        vec2 w = vec2(q.x + q.y, q.x - q.y) / cell;
        float d = length(w - floor(w + 0.5)) * 2.0;
        float radius = clamp((0.30 - l) / 0.30, 0.0, 1.0) * 0.8;
        float dots = radius > 0.02 ? 1.0 - smoothstep(radius - 0.08, radius + 0.08, d) : 0.0;
        g *= 1.0 - 0.45 * dots;
        g = (g * vec3(1.0, 0.98, 0.93) + 0.03) * (1.0 - 0.92 * ink);   // papel un poco cálido y la tinta encima
        return g * g;                                             // de vuelta a lineal
    }
    if (m == 21)                                    // pixel art: la imagen ya viene en bloques (main)
        return posterize(saturate3(c, 1.15), 7.0);
    return c;
}

vec3 splitColors(int s, bool shadowsSide) {
    if (s == 1) return shadowsSide ? vec3(0.82, 0.95, 1.15) : vec3(1.15, 1.0, 0.82);
    if (s == 2) return shadowsSide ? vec3(0.9, 1.12, 0.92) : vec3(1.12, 0.9, 1.08);
    if (s == 3) return shadowsSide ? vec3(1.05, 0.85, 1.12) : vec3(1.12, 1.08, 0.82);
    if (s == 4) return shadowsSide ? vec3(0.85, 1.05, 1.1) : vec3(1.15, 0.92, 0.9);
    if (s == 5) return shadowsSide ? vec3(0.8, 1.02, 1.02) : vec3(1.12, 0.98, 0.88);
    return vec3(1.0);
}

const float HUES[9] = float[9](0.0, 0.0, 30.0, 58.0, 120.0, 180.0, 225.0, 275.0, 320.0);

void main() {
    int m = int(params.mode + 0.5);
    vec2 suv = uv;
    if (m == 21 && params.strength > 0.0) {         // pixel art: bloques de 6 píxeles a 1080 líneas
        vec2 size = vec2(textureSize(scene, 0));
        float block = max(2.0, floor(size.y / 180.0));
        suv = (floor(uv * size / block) + 0.5) * block / size;
    }
    vec3 c = texture(scene, suv).rgb;

    int a = int(params.ambient + 0.5);
    if (a != 0)
        c = mix(c, max(ambientLook(c, a, uv), 0.0), params.ambientStr);

    c *= exp2(params.exposure * 2.0);
    c *= vec3(1.0 + 0.12 * params.temperature, 1.0 - 0.06 * params.tint, 1.0 - 0.12 * params.temperature);
    c *= vec3(1.0 + 0.03 * params.tint, 1.0, 1.0 + 0.03 * params.tint);
    c = applyContrast(c, 1.0 + params.contrast * 0.6);
    if (params.gamma != 0.0)
        c = pow(max(c, 0.0), vec3(exp2(-params.gamma)));
    if (params.highlights != 0.0 || params.shadows != 0.0) {
        float y = sqrt(max(luma(c), 0.0));
        float sw = 1.0 - smoothstep(0.0, 0.5, y), hw = smoothstep(0.5, 1.0, y);
        c *= exp2(params.shadows * 0.8 * sw + params.highlights * 0.8 * hw);
    }
    c = saturate3(c, 1.0 + params.saturation);

    int s = int(params.split + 0.5);
    if (s != 0)
        c = mix(c, splitTone(c, splitColors(s, true), splitColors(s, false)), params.splitAmt);

    int iso = int(params.isolate + 0.5);
    if (iso != 0) {
        vec2 hs = hueSat(c);
        float dh = abs(mod(hs.x - HUES[iso] + 180.0, 360.0) - 180.0);
        float keep = (1.0 - smoothstep(18.0, 32.0, dh)) * smoothstep(0.12, 0.25, hs.y);
        c = mix(vec3(luma(c)), c, keep);
    }

    if (m != 0)
        c = mix(c, max(filterLook(c, m, uv), 0.0), params.strength);

    color = vec4(max(c, 0.0), 1.0);
}
