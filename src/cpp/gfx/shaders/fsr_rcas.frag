#version 450
// AMD FidelityFX Super Resolution 1.0, Robust Contrast-Adaptive Sharpening (RCAS), the float path of ffx_fsr1.h.
// Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.
// Sharpens EASU's output at the output's size.
layout(set = 0, binding = 0) uniform sampler2D source;
layout(push_constant) uniform Constants {
    vec4 con; // x: sharpness, 1 at full strength, halving per stop
} pc;
layout(location = 0) out vec4 color;

const float kRcasLimit = 0.25 - 1.0 / 16.0;

float Max3(float a, float b, float c) { return max(a, max(b, c)); }
float Min3(float a, float b, float c) { return min(a, min(b, c)); }

void main() {
    //    b
    //  d e f
    //    h
    ivec2 ip = ivec2(gl_FragCoord.xy);
    ivec2 last = textureSize(source, 0) - 1;
    vec3 b = texelFetch(source, clamp(ip + ivec2(0, -1), ivec2(0), last), 0).rgb;
    vec3 d = texelFetch(source, clamp(ip + ivec2(-1, 0), ivec2(0), last), 0).rgb;
    vec3 e = texelFetch(source, ip, 0).rgb;
    vec3 f = texelFetch(source, clamp(ip + ivec2(1, 0), ivec2(0), last), 0).rgb;
    vec3 h = texelFetch(source, clamp(ip + ivec2(0, 1), ivec2(0), last), 0).rgb;
    float bL = b.b * 0.5 + (b.r * 0.5 + b.g);
    float dL = d.b * 0.5 + (d.r * 0.5 + d.g);
    float eL = e.b * 0.5 + (e.r * 0.5 + e.g);
    float fL = f.b * 0.5 + (f.r * 0.5 + f.g);
    float hL = h.b * 0.5 + (h.r * 0.5 + h.g);
    // Noise detection: less sharpening where the centre stands out from all its neighbours.
    float nz = 0.25 * bL + 0.25 * dL + 0.25 * fL + 0.25 * hL - eL;
    float range = Max3(Max3(bL, dL, eL), fL, hL) - Min3(Min3(bL, dL, eL), fL, hL);
    nz = clamp(abs(nz) / max(range, 1.0 / 32768.0), 0.0, 1.0);
    nz = -0.5 * nz + 1.0;
    vec3 mn4 = min(min(b, d), min(f, h));
    vec3 mx4 = max(max(b, d), max(f, h));
    vec3 hitMin = mn4 / max(4.0 * mx4, vec3(1.0 / 32768.0));
    vec3 hitMax = (1.0 - mx4) / min(4.0 * mn4 - 4.0, vec3(-1.0 / 32768.0));
    vec3 lobeRGB = max(-hitMin, hitMax);
    float lobe = max(-kRcasLimit, min(Max3(lobeRGB.r, lobeRGB.g, lobeRGB.b), 0.0)) * pc.con.x;
    lobe *= nz;
    float rcpL = 1.0 / (4.0 * lobe + 1.0);
    color = vec4((lobe * (b + d + f + h) + e) * rcpL, 1.0);
}
