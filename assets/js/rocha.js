// Rocha em 3D: bruta por fora, com dois cortes polidos que mostram a foto da chapa.
// WebGL puro, sem bibliotecas. Se algo falhar, fica a imagem parada (assets/img/rocha.webp).
(() => {
  const palco = document.getElementById('rocha');
  if (!palco || !('IntersectionObserver' in window)) return;
  const tela = palco.querySelector('canvas'), botoes = [...document.querySelectorAll('[data-pedra]')];
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  const COMUM = `#version 300 es
  precision highp float;
  const int N = 17;
  uniform vec4 uPl[N];
  float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float ruido(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }`;
  const VS = COMUM + `
  in vec3 aDir; uniform mat3 uRot; uniform float uAsp; out vec3 vP; out vec3 vW;
  void main(){
    float r = 9., pol = 9.;
    for (int i=0;i<N;i++){ float d = dot(aDir,uPl[i].xyz); if (d>.02){ float q = uPl[i].w/d; r = min(r,q); if (i<2) pol = min(pol,q); } }
    vec3 p = aDir*r;
    float livre = smoothstep(0.,.12,pol-r);
    float n = ruido(p*3.1+7.)*.6 + ruido(p*7.+3.)*.28 + ruido(p*15.)*.12;
    p -= aDir*livre*n*.17;
    vP = p; vW = uRot*p;
    float z = 4.6 - vW.z, f = 3.8;
    gl_Position = vec4(vW.x*f/max(uAsp,1.), vW.y*f*min(uAsp,1.), (z-2.)/4.*z*2.-z, z);
  }`;
  const FS = COMUM + `
  in vec3 vP; in vec3 vW; uniform mat3 uRot; uniform sampler2D uTex; out vec4 cor;
  float relevo(vec3 p){ return ruido(p*9.)*.5 + ruido(p*21.)*.27 + ruido(p*47.)*.15 + ruido(p*96.)*.08; }
  vec3 foto(vec2 u){ vec3 c = texture(uTex,u).rgb; return c*c; }
  float caixa(vec3 r, vec3 d, float a, float b){ return smoothstep(a,b,dot(r,d)); }
  void main(){
    int k = -1;
    for (int i=0;i<2;i++) if (dot(vP,uPl[i].xyz) > uPl[i].w-.004) k = i;
    vec3 V = normalize(vec3(0,0,4.6)-vW), L1 = normalize(vec3(-.55,.75,.75)), L2 = normalize(vec3(.95,.1,-.25));
    vec3 c;
    if (k >= 0) {
      vec3 n = uPl[k].xyz, t = normalize(cross(vec3(0,1,0),n)), b = cross(n,t);
      vec3 base = foto(vec2(dot(vP,t)*.42+.5, .5-dot(vP,b)*.64));
      vec3 N = normalize(uRot*n), R = reflect(-V,N);
      float fr = .05 + .95*pow(1.-max(dot(N,V),0.),5.);
      float luz = caixa(R,normalize(vec3(-.5,.75,.6)),.86,.93)*.9 + caixa(R,normalize(vec3(.75,.35,.6)),.95,.975)*.5 + max(R.y,0.)*.12;
      float faixa = smoothstep(.16,.0,abs(dot(R,normalize(vec3(.8,-.35,.1)))-.12));
      c = base*(.42 + .8*max(dot(N,L1),0.)) + luz*(fr*1.6+.06) + vec3(.85,.92,1.)*faixa*(.07+fr*.5);
    } else {
      vec3 g = normalize(cross(dFdx(vP),dFdy(vP)));
      float e = .006, h = relevo(vP);
      vec3 gr = vec3(relevo(vP+vec3(e,0,0))-h, relevo(vP+vec3(0,e,0))-h, relevo(vP+vec3(0,0,e))-h)/e;
      vec3 n = normalize(g - .11*(gr-g*dot(gr,g)));
      vec3 w = pow(abs(g),vec3(4.)); w /= w.x+w.y+w.z;
      vec3 base = foto(vP.zy*.42+.5)*w.x + foto(vP.xz*.42+.5)*w.y + foto(vP.xy*.42+.5)*w.z;
      float m = dot(base,vec3(.3,.55,.15));
      base = mix(vec3(m),base,.55)*.62 + .035;
      vec3 N = normalize(uRot*n);
      float fenda = smoothstep(.22,.62,h);
      c = base*(.10 + 1.25*max(dot(N,L1),0.))*(.45+.55*fenda);
      c += (m*.8+.02)*vec3(.42,.55,.95)*max(dot(normalize(uRot*normalize(mix(g,n,.45))),L2),0.)*.75;
      c += pow(max(dot(N,normalize(L1+V)),0.),40.)*.10*fenda;
    }
    cor = vec4(sqrt(clamp(c,0.,1.)),1.);
  }`;

  const u3 = (x,y,z) => { const m = Math.hypot(x,y,z); return [x/m,y/m,z/m]; };
  // Os dois primeiros planos são os cortes polidos; os outros são quebras naturais
  const PLANOS = [
    [.10,.16,1,.60],[1,.10,.12,.86],
    [-1,.15,.35,.98],[-.75,.75,.5,.98],[-.2,1,.1,.80],[.55,1,-.1,.90],[.75,.8,.55,1.02],[.3,-1,.2,.74],[-.6,-.9,.35,.90],
    [.8,-.75,.4,1.0],[0,.1,-1,.80],[-.8,0,-.7,.90],[.75,.2,-.8,.90],[.1,.8,-.75,.88],[-.1,-.7,-.8,.88],[-.6,.6,-.6,.95],[-.95,-.35,.6,1.0]
  ].flatMap(([x,y,z,d]) => [...u3(x,y,z), d]);

  function esfera(n){
    const t = (1+Math.sqrt(5))/2, v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(p => u3(...p));
    let f = [0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];
    while (n--) {
      const g = [], meio = new Map();
      const m = (a,b) => { const k = a<b ? a*1e6+b : b*1e6+a; if (!meio.has(k)) { meio.set(k,v.length); v.push(u3(v[a][0]+v[b][0],v[a][1]+v[b][1],v[a][2]+v[b][2])); } return meio.get(k); };
      for (let i=0;i<f.length;i+=3) { const [a,b,c]=[f[i],f[i+1],f[i+2]], x=m(a,b), y=m(b,c), z=m(c,a); g.push(a,x,z,b,y,x,c,z,y,x,y,z); }
      f = g;
    }
    return [new Float32Array(v.flat()), new Uint32Array(f)];
  }

  let gl, locais, total, giro = .42, alvo = null, inclina = .16, impulso = 0, visivel = false, quadro = 0, antes = 0, arrasta = null;

  function textura(img){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  const carregar = src => new Promise((ok,erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });

  async function iniciar(){
    gl = tela.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
    if (!gl) throw 0;
    const prog = gl.createProgram();
    [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]].forEach(([t,s]) => {
      const o = gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o);
      if (!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(prog,o);
    });
    gl.linkProgram(prog); gl.useProgram(prog);
    const [v,f] = esfera(innerWidth < 700 ? 5 : 6); total = f.length;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog,'aDir'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,3,gl.FLOAT,false,0,0);
    locais = { rot: gl.getUniformLocation(prog,'uRot'), asp: gl.getUniformLocation(prog,'uAsp') };
    gl.uniform4fv(gl.getUniformLocation(prog,'uPl'),new Float32Array(PLANOS));
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    [[gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT],[gl.TEXTURE_WRAP_T,gl.MIRRORED_REPEAT],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]].forEach(([p,x]) => gl.texParameteri(gl.TEXTURE_2D,p,x));
    gl.enable(gl.DEPTH_TEST);
    textura(await carregar(botoes[0].dataset.pedra));
    palco.classList.add('viva');
    desenhar(); acordar();
  }

  function desenhar(){
    const e = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(tela.clientWidth*e), h = Math.round(tela.clientHeight*e);
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const c = Math.cos(giro), s = Math.sin(giro), C = Math.cos(inclina), S = Math.sin(inclina);
    gl.uniformMatrix3fv(locais.rot,false,[c,S*s,-C*s, 0,C,S, s,-S*c,C*c]);
    gl.uniform1f(locais.asp,w/h);
    gl.drawElements(gl.TRIANGLES,total,gl.UNSIGNED_INT,0);
  }
  function passo(t){
    quadro = 0;
    const dt = Math.min((t-antes)/1000,.05); antes = t;
    if (alvo !== null) { giro += (alvo-giro)*Math.min(1,4*dt); if (Math.abs(alvo-giro) < .02) alvo = null; }
    else if (!arrasta) { giro += ((calmo.matches ? 0 : .22) + impulso)*dt; impulso *= Math.exp(-2.5*dt); }
    desenhar(); acordar();
  }
  function acordar(){
    if (quadro || !visivel || !locais || document.hidden) return;
    if (calmo.matches && !arrasta && Math.abs(impulso) < .01) return;
    quadro = requestAnimationFrame(passo);
  }
  document.addEventListener('visibilitychange',acordar);
  addEventListener('resize',() => palco.classList.contains('viva') && desenhar());

  tela.addEventListener('pointerdown',e => { alvo = null; arrasta = {x:e.clientX,y:e.clientY,t:e.timeStamp}; tela.setPointerCapture(e.pointerId); acordar(); });
  tela.addEventListener('pointermove',e => {
    if (!arrasta) return;
    const dx = (e.clientX-arrasta.x)*.008, dt = Math.max(e.timeStamp-arrasta.t,1)/1000;
    giro += dx; inclina = Math.max(-.5,Math.min(.7,inclina+(e.clientY-arrasta.y)*.005));
    impulso = Math.max(-4,Math.min(4,dx/dt)); arrasta = {x:e.clientX,y:e.clientY,t:e.timeStamp};
  });
  ['pointerup','pointercancel'].forEach(n => tela.addEventListener(n,() => { arrasta = null; acordar(); }));

  botoes.forEach(b => b.addEventListener('click',async () => {
    botoes.forEach(o => o.setAttribute('aria-pressed',o === b));
    if (!palco.classList.contains('viva')) return;
    try { 
      textura(await carregar(b.dataset.pedra));
      // vira o corte polido para a frente
      const frente = .3 + Math.round((giro-.3)/(2*Math.PI))*2*Math.PI;
      impulso = 0;
      if (calmo.matches) giro = frente; else alvo = frente;
      desenhar(); acordar();
     } catch {}
  }));

  let comecou = false;
  new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    if (visivel && !comecou) { comecou = true; iniciar().catch(x => { locais = null; palco.classList.remove('viva'); palco.classList.add('parada'); if (x && x.message) console.warn('Rocha 3D:',x.message); }); }
    antes = performance.now(); acordar();
  },{rootMargin:'200px 0px'}).observe(palco);
})();
