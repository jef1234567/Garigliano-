// Ciel : sphère en shader (dégradé, soleil, nuages, étoiles et lune la nuit).
import * as THREE from "three";

/**
 * Crée la sphère de ciel (Ep d'origine). Uniformes : `n` (0 jour à 1 nuit),
 * `s` (direction du soleil), `t` (temps, défilement des nuages).
 * @returns {{maillage: THREE.Mesh, uniformes: {n: {value: number}, s: {value: THREE.Vector3}, t: {value: number}}}}
 */
export function creerCiel() {
  const uniformes = { n: { value: 0 }, s: { value: new THREE.Vector3(0, 1, 0) }, t: { value: 0 } };
  const maillage = new THREE.Mesh(
    new THREE.SphereGeometry(3e4, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: uniformes,
      vertexShader:
        "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 d;uniform float n,t;uniform vec3 s;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float b(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*v(p);p=p*2.07+3.1;w*=.5;}return a;}
 void main(){vec3 q=normalize(d);float e=max(q.y,0.);vec3 c=mix(vec3(.70,.79,.83),vec3(.16,.36,.60),pow(e,.55));float k=max(dot(q,s),0.);c+=vec3(1.,.85,.6)*(pow(k,900.)*3.+pow(k,14.)*.16);
 vec2 p=q.xz/(e+.12);float o=b(p*1.1+t*.004);o=smoothstep(.5,.8,o)*smoothstep(.02,.22,e);c=mix(c,vec3(.97,.97,.96)-.22*b(p*2.3+5.),o*.85);
 vec3 N=mix(vec3(.035,.05,.075),vec3(.008,.014,.032),pow(e,.5));vec2 g=q.xz/(1.+e)*190.;float st=step(.9925,h(floor(g)))*smoothstep(.45,.0,length(fract(g)-.5));N+=st*.75*smoothstep(.02,.2,e)*(1.-o);N+=vec3(.8,.85,.95)*(smoothstep(.9996,.9998,k)+pow(k,60.)*.07);N=mix(N,vec3(.045,.055,.07),o*.5);
 gl_FragColor=vec4(mix(c,N,n),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  maillage.frustumCulled = false;
  maillage.renderOrder = -10;
  return { maillage, uniformes };
}
