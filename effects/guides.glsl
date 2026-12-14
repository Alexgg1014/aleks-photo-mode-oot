#version 450
// Alek's Photo Mode: cuadrículas para encuadrar. El mod la apaga unos cuadros antes de cada foto: nunca sale en ella.
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    float aspect;      // el mismo formato que frame.glsl; 0 = pantalla completa
    float grid;        // el índice de la opción "grid"
} params;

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

// Qué tanto cae este píxel sobre una línea a `at` (0 a 1) en un eje de `px` píxeles.
float line(float v, float at, float px) {
    return 1.0 - smoothstep(0.6, 1.6, abs(v - at) * px);
}

void main() {
    vec2 size = vec2(textureSize(scene, 0));
    vec3 c = texture(scene, uv).rgb;
    vec4 rect = pictureRect(size);
    vec2 lp = (uv - rect.xy) / rect.zw;
    vec2 rp = rect.zw * size;
    int g = int(params.grid + 0.5);
    float a = 0.0;
    if (lp.x >= 0.0 && lp.x <= 1.0 && lp.y >= 0.0 && lp.y <= 1.0) {
        if (g == 1 || g == 2 || g == 3) {
            float s1 = g == 1 ? 1.0 / 3.0 : (g == 2 ? 0.25 : 0.381966);
            float s2 = g == 1 ? 2.0 / 3.0 : (g == 2 ? 0.75 : 0.618034);
            a = max(max(line(lp.x, s1, rp.x), line(lp.x, s2, rp.x)), max(line(lp.y, s1, rp.y), line(lp.y, s2, rp.y)));
            if (g == 2)
                a = max(a, max(line(lp.x, 0.5, rp.x), line(lp.y, 0.5, rp.y)));
        } else if (g == 4) {                               // diagonales de esquina a esquina
            vec2 p = lp * rp;
            float n = length(rp);
            float d1 = abs(p.x * rp.y - p.y * rp.x) / n;
            float d2 = abs(p.x * rp.y + p.y * rp.x - rp.x * rp.y) / n;
            a = 1.0 - smoothstep(0.6, 1.6, min(d1, d2));
        } else if (g == 5) {                               // centro: cruz y círculo
            vec2 p = (lp - 0.5) * rp;
            float crs = min(abs(p.x), abs(p.y));
            float near = max(abs(p.x), abs(p.y));
            a = (1.0 - smoothstep(0.6, 1.6, crs)) * (1.0 - step(rp.y * 0.03, near));
            a = max(a, 1.0 - smoothstep(0.6, 1.6, abs(length(p) - rp.y * 0.08)));
        } else if (g == 6) {                               // zona segura: 90 % y 80 %
            vec2 d = abs(lp - 0.5);
            float r1 = max(d.x / 0.45, d.y / 0.45);
            float r2 = max(d.x / 0.40, d.y / 0.40);
            float px = min(rp.x, rp.y) * 0.45;
            a = max(1.0 - smoothstep(0.6, 1.6, abs(r1 - 1.0) * px), 0.6 * (1.0 - smoothstep(0.6, 1.6, abs(r2 - 1.0) * px)));
        } else if (g >= 7 && g <= 10) {                    // espiral áurea en sus 4 orientaciones
            vec2 q = lp;
            if (g == 8 || g == 10) q.x = 1.0 - q.x;
            if (g == 9 || g == 10) q.y = 1.0 - q.y;
            const float B = 0.30634896;                    // ln(phi) / (pi / 2)
            const float TAU = 6.28318531;
            vec2 v0 = (vec2(0.0) - vec2(0.7236)) * rp;     // del polo a la esquina donde empieza
            vec2 v = (q - vec2(0.7236)) * rp;
            float r0 = length(v0), th0 = atan(v0.y, v0.x);
            float r = length(v), th = atan(v.y, v.x);
            float best = 1e9;
            for (int k = -6; k <= 1; k++) {
                float rk = r0 * exp(B * (th + TAU * float(k) - th0));
                if (rk < r0 * 1.02)
                    best = min(best, abs(r - rk));
            }
            a = 1.0 - smoothstep(0.6, 1.6, best);
            // y los cuadros donde se apoya: la proporción áurea
            a = max(a, 0.5 * max(line(q.x, 0.618034, rp.x), line(q.y, 0.618034, rp.y)));
        }
    }
    // Blanco con una sombra ligera para que se vea sobre cielo claro y sobre lo oscuro.
    c = mix(c, c * 0.35, a * 0.35);
    c = mix(c, vec3(0.9), a * 0.55);
    color = vec4(max(c, 0.0), 1.0);
}
