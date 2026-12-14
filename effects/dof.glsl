#version 450
// Alek's Photo Mode: profundidad de campo (bokeh de disco, con apertura f/) y niebla, con la profundidad de la escena.
// Va antes del upscale (es el único punto con `depth`, docs/modding/gfx.md "The scene's depth"). Experimental: la API
// marca la profundidad como Preview.
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(set = 0, binding = 1) uniform sampler2D depth;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    vec4 depthModel;   // lo llena el renderer: no se toca
    vec4 fogColor;     // rgb lineal de la niebla
    float focus;       // metros; <= 0: lo que está en el centro de la pantalla
    float aperture;    // 1.4 / número f: f/1.4 = 1, f/16 = 0.0875
    float maxRadius;   // radio máximo del desenfoque, en píxeles (al tamaño de render)
    float dofOn;       // 1 con profundidad de campo
    float fog;         // 0 a 1
    float preview;     // 1: "Ver enfoque", el mapa del desenfoque en vez de la foto
} params;

const int TAPS = 32;
const float GOLDEN = 2.39996323;

// Distancia a la cámara en metros; 1e30 para el cielo
float linearDepth(vec2 p) {
    float d = texture(depth, p * params.depthModel.zw).r;
    float den = d - params.depthModel.x;
    float v = params.depthModel.y / den;
    return (abs(den) < 1e-7 || !(v > 0.0)) ? 1e30 : v;
}

// Radio del círculo de confusión en píxeles para una distancia
float coc(float dist, float focus) {
    float k = abs(dist - focus) / max(dist, 0.05);       // 0 en el plano de enfoque, tiende a 1 lejos
    return clamp(k * params.aperture * 2.4, 0.0, 1.0) * params.maxRadius;
}

void main() {
    float d0 = linearDepth(uv);
    vec3 c = texture(scene, uv).rgb;

    if (params.dofOn > 0.5) {
        float focus = params.focus;
        if (focus <= 0.0) {   // auto: el más cercano de 5 puntos al centro, sin pasar de 200 m
            focus = 1e30;
            for (int i = 0; i < 5; i++) {
                vec2 o = (i == 0) ? vec2(0.0) : 0.02 * vec2(i == 1 ? 1.0 : (i == 2 ? -1.0 : 0.0),
                                                           i == 3 ? 1.0 : (i == 4 ? -1.0 : 0.0));
                focus = min(focus, linearDepth(vec2(0.5) + o));
            }
            focus = min(focus, 200.0);
        }
        vec2 px = 1.0 / vec2(textureSize(scene, 0));
        float r0 = coc(d0, focus);
        if (params.preview > 0.5) {   // verde enfocado, rojo desenfocado, sobre la imagen en gris
            float k = clamp(r0 / max(params.maxRadius, 1.0), 0.0, 1.0);
            float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
            color = vec4(mix(vec3(y), mix(vec3(0.1, 0.9, 0.2), vec3(0.95, 0.1, 0.1), k) * (0.3 + y), 0.6), 1.0);
            return;
        }
        if (r0 >= 0.5) {
            vec3 sum = c;
            float wsum = 1.0;
            for (int i = 0; i < TAPS; i++) {
                float t = (float(i) + 0.5) / float(TAPS);
                float r = sqrt(t) * r0;
                float a = float(i) * GOLDEN;
                vec2 p = uv + vec2(cos(a), sin(a)) * r * px;
                float ds = linearDepth(p);
                float rs = coc(ds, focus);
                // Lo de adelante solo cuenta si su propio desenfoque llega hasta aquí: así lo enfocado del frente no
                // se "derrama" sobre el fondo.
                float w = (ds < d0) ? clamp(rs - r + 1.0, 0.0, 1.0) : 1.0;
                vec3 s = texture(scene, p).rgb;
                w *= 1.0 + 2.0 * max(dot(s, vec3(0.333)) - 0.7, 0.0);   // lo brillante pesa más: bokeh
                sum += s * w;
                wsum += w;
            }
            c = sum / wsum;
        }
    }

    if (params.fog > 0.0) {
        float dist = min(d0, 600.0);
        float f = 1.0 - exp(-dist * params.fog * 0.025);
        c = mix(c, params.fogColor.rgb, f * (0.35 + 0.6 * params.fog));
    }

    color = vec4(c, 1.0);
}
