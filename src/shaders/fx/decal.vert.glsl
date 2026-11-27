attribute vec4 aCol; varying vec4 vCol; varying vec2 vUv;
void main(){
  vCol = aCol; vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
