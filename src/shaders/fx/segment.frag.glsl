precision highp float; varying vec4 vCol; varying vec2 vUv;
void main(){
  float a = 1.0 - abs(vUv.y); a = a * a * (3.0 - 2.0 * a);
  gl_FragColor = vec4(vCol.rgb * vCol.a * (0.35 + 0.65 * a) * step(0.0, a), 1.0);
}
