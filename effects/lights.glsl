#version 450
// Alek's Photo Mode: dos luces falsas. El juego no tiene luces que un mod pueda poner, así que se calculan aquí con la
// profundidad de la escena: la posición de cada pixel en el espacio de la cámara sale del uv y la distancia, la normal
// de las derivadas de esa posición, y cada luz suma su color según la distancia y hacia dónde mira la superficie.
// Va antes del upscale (el único punto con `depth`, igual que dof.glsl).
layout(set = 0, binding = 0) uniform sampler2D scene;
layout(set = 0, binding = 1) uniform sampler2D depth;
layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 color;
layout(push_constant) uniform Params {
    vec4 depthModel;   // lo llena el renderer: no se toca
    vec4 view;         // x: tan(fov / 2), y: ancho / alto, z: oscurecer 0 a 1
    vec4 posA;         // uv de la luz, su distancia a la cámara y su alcance, en metros
    vec4 colA;         // rgb lineal, fuerza
    vec4 posB;
    vec4 colB;
} params;

// Distancia a la cámara en metros; 1e30 para el cielo
float linearDepth(vec2 p) {
    float d = texture(depth, p * params.depthModel.zw).r;
    float den = d - params.depthModel.x;
    float v = params.depthModel.y / den;
    return (abs(den) < 1e-7 || !(v > 0.0)) ? 1e30 : v;
}

// Un punto de la pantalla a una distancia z, en el espacio de la cámara (z hacia adelante, y hacia arriba)
vec3 viewPos(vec2 p, float z) {
    return vec3((p.x - 0.5) * 2.0 * params.view.x * params.view.y * z, (0.5 - p.y) * 2.0 * params.view.x * z, z);
}

vec3 lightAt(vec3 P, vec3 N, vec4 pos, vec4 col, vec3 base) {
    if (col.a <= 0.0)
        return vec3(0.0);
    vec3 d = viewPos(pos.xy, pos.z) - P;
    float dist = length(d);
    float att = clamp(1.0 - dist / max(pos.w, 0.1), 0.0, 1.0);
    att *= att;
    float facing = max(dot(N, d / max(dist, 1e-3)), 0.0) * 0.75 + 0.25;   // con un poco de luz envolvente
    return base * col.rgb * (col.a * 2.0 * att * facing);
}

void main() {
    vec3 c = texture(scene, uv).rgb;
    float z = linearDepth(uv);
    if (z > 1e29) {   // el cielo: solo se oscurece, a la mitad
        color = vec4(c * (1.0 - 0.5 * params.view.z), 1.0);
        return;
    }
    vec3 P = viewPos(uv, z);
    vec3 N = normalize(cross(dFdx(P), dFdy(P)) + vec3(0.0, 0.0, -1e-6));
    if (N.z > 0.0)
        N = -N;   // de cara a la cámara
    vec3 base = c;
    c *= 1.0 - params.view.z;
    c += lightAt(P, N, params.posA, params.colA, base);
    c += lightAt(P, N, params.posB, params.colB, base);
    color = vec4(c, 1.0);
}
