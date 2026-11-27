precision highp float; varying vec4 vCol; varying vec2 vUv; varying float vAdd;
void main(){
  float a = smoothstep(1.0, 0.25, length(vUv)) * vCol.a;
  gl_FragColor = vec4(vCol.rgb * a, a * (1.0 - vAdd));
}
