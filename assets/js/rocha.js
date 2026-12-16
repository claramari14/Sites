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
    float pol = 9., soma = 0.;
    for (int i=0;i<N;i++){ float d = dot(aDir,uPl[i].xyz); if (d>.02){ float q = uPl[i].w/d; if (i<2) pol = min(pol,q); else soma += exp(-30.*q); } }
    float r = min(pol,-log(soma)/30.+.02);
    vec3 p = aDir*r;
    float livre = smoothstep(0.,.12,pol-r);
    float n = ruido(p*3.1+7.)*.6 + ruido(p*7.+3.)*.28 + ruido(p*15.)*.12;
    p -= aDir*livre*n*.17;
    vP = p; vW = uRot*p;
    float z = 4.6 - vW.z, f = 3.8;
    gl_Position = vec4(vW.x*f/max(uAsp,1.), vW.y*f*min(uAsp,1.), (z-2.)/4.*z*2.-z, z);
  }`;
  const FS = COMUM + `
  in vec3 vP; in vec3 vW; uniform mat3 uRot; uniform sampler2D uTex; uniform float uGanho; out vec4 cor;
  float relevo(vec3 p){ return ruido(p*9.)*.5 + ruido(p*21.)*.27 + ruido(p*47.)*.15 + ruido(p*96.)*.08; }
  vec3 foto(vec2 u){ vec3 c = texture(uTex,u).rgb; return c*c*uGanho; }
  float caixa(vec3 r, vec3 d, float a, float b){ return smoothstep(a,b,dot(r,d)); }
  void main(){
    int k = -1;
    for (int i=0;i<2;i++) if (dot(vP,uPl[i].xyz) > uPl[i].w-.0015) k = i;
    // Luz de estúdio escuro: contraluz nas bordas e um foco que acende o corte polido
    vec3 V = normalize(vec3(0,0,4.6)-vW);
    vec3 tras = normalize(vec3(-.45,.85,-.12)), lado = normalize(vec3(.95,.25,-.18)), foco = normalize(vec3(.56,.12,.82));
    vec3 c;
    if (k >= 0) {
      vec3 n = uPl[k].xyz, t = normalize(cross(vec3(0,1,0),n)), b = cross(n,t);
      vec3 base = foto(vec2(dot(vP,t)*.42+.5, .5-dot(vP,b)*.64));
      vec3 N = normalize(uRot*n), R = reflect(-V,N);
      float fr = .05 + .95*pow(1.-max(dot(N,V),0.),5.);
      float aceso = smoothstep(.66,.985,dot(N,foco));
      // a luz atravessa a face em vez de acender tudo de uma vez
      float varre = smoothstep(-.55,.35,aceso*2.1-.75-dot(vW,normalize(vec3(.8,-.6,0)))*.55);
      float brilho = smoothstep(.10,0.,abs(dot(R,normalize(vec3(.75,-.6,.1)))-.05));
      // foco de luz concentrado: o resto da face cai na sombra
      vec2 q = vW.xy-vec2(.10,.26);
      float poca = exp(-dot(q,q)*2.1);
      c = base*(.010 + 1.25*aceso*varre*(.10+.90*poca));
      c += vec3(.88,.93,1.)*(brilho*(.05+fr*.5)*(.25+aceso) + fr*.35*smoothstep(.5,.95,dot(R,tras)));
    } else {
      vec3 g = normalize(cross(dFdx(vP),dFdy(vP)));
      float e = .005, h = relevo(vP);
      vec3 gr = vec3(relevo(vP+vec3(e,0,0))-h, relevo(vP+vec3(0,e,0))-h, relevo(vP+vec3(0,0,e))-h)/e;
      gr -= g*dot(gr,g);
      vec3 w = pow(abs(g),vec3(4.)); w /= w.x+w.y+w.z;
      vec3 base = foto(vP.zy*.42+.5)*w.x + foto(vP.xz*.42+.5)*w.y + foto(vP.xy*.42+.5)*w.z;
      float m = dot(base,vec3(.3,.55,.15));
      base = mix(vec3(m),base,.5)*.5 + .06;
      vec3 N = normalize(uRot*normalize(g - .10*gr)), G = normalize(uRot*g);
      float fenda = smoothstep(.25,.62,h);
      float l1 = max(dot(N,tras),0.)*smoothstep(-.1,.45,dot(G,tras));
      float l2 = max(dot(N,lado),0.)*smoothstep(.0,.5,dot(G,lado));
      float l3 = max(dot(N,normalize(vec3(-.8,.35,.5))),0.);
      c = base*(vec3(1.,.98,.95)*l1*1.15 + vec3(.62,.74,1.)*l2*.75 + l3*.17 + .006)*(.35+.65*fenda);
      c += vec3(.9,.95,1.)*(pow(max(dot(N,normalize(tras+V)),0.),28.)*.16 + pow(max(dot(N,normalize(lado+V)),0.),28.)*.10)*fenda;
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
    // Encosta os vértices na linha dos cortes, para a borda polida sair limpa
    const q = (d,i) => { const c = d[0]*PLANOS[i*4]+d[1]*PLANOS[i*4+1]+d[2]*PLANOS[i*4+2]; return c > .02 ? PLANOS[i*4+3]/c : 9; };
    const bruta = d => { let x = 0; for (let i=2;i<PLANOS.length/4;i++) { const y = q(d,i); if (y < 9) x += Math.exp(-30*y); } return -Math.log(x)/30+.02; };
    const presos = new Set();
    [d => Math.min(q(d,0),q(d,1))-bruta(d), d => Math.min(q(d,0),q(d,1)) < bruta(d)+.02 ? q(d,0)-q(d,1) : NaN].forEach(campo => {
      const val = v.map(campo), novo = new Map();
      for (let i=0;i<f.length;i++) {
        const a = f[i], b = f[i%3 === 2 ? i-2 : i+1];
        if (!(val[a]*val[b] < 0)) continue;
        const t = val[a]/(val[a]-val[b]), k = t < .5 ? a : b, dist = t < .5 ? t : 1-t;
        if (presos.has(k) || (novo.has(k) && novo.get(k)[0] <= dist)) continue;
        novo.set(k,[dist,u3(...[0,1,2].map(j => v[a][j]+(v[b][j]-v[a][j])*t))]);
      }
      novo.forEach(([,d],k) => { v[k] = d; presos.add(k); });
    });
    return [new Float32Array(v.flat()), new Uint32Array(f)];
  }

  const EIXO = -.3, FRENTE = .62;
  // Devagar quando um corte está na luz, um pouco mais rápido na parte bruta
  const ritmo = () => .07 + .31*Math.pow((1-Math.cos(giro-.45))/2,1.2);
  let gl, locais, total, giro = .62, alvo = null, inclina = .16, impulso = 0, visivel = false, quadro = 0, antes = 0, arrasta = null;

  function textura(img){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    // pedras escuras recebem mais luz, para o veio aparecer
    const m = document.createElement('canvas'); m.width = m.height = 16;
    const x = m.getContext('2d'); x.drawImage(img,0,0,16,16);
    const d = x.getImageData(0,0,16,16).data; let soma = 0;
    for (let i=0;i<d.length;i+=4) soma += (d[i]*.3+d[i+1]*.55+d[i+2]*.15)/255;
    gl.uniform1f(locais.ganho,Math.max(1,Math.min(3.2,Math.pow(.215/(soma/256),2.2))));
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
    locais = { rot: gl.getUniformLocation(prog,'uRot'), asp: gl.getUniformLocation(prog,'uAsp'), ganho: gl.getUniformLocation(prog,'uGanho') };
    gl.uniform4fv(gl.getUniformLocation(prog,'uPl'),new Float32Array(PLANOS));
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    [[gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT],[gl.TEXTURE_WRAP_T,gl.MIRRORED_REPEAT],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]].forEach(([p,x]) => gl.texParameteri(gl.TEXTURE_2D,p,x));
    gl.enable(gl.DEPTH_TEST);
    // vale a pedra escolhida mesmo se o toque veio antes de o 3D ficar pronto
    const escolhida = () => botoes.find(b => b.getAttribute('aria-pressed') === 'true') || botoes[0];
    let b = escolhida(), img = await carregar(b.dataset.pedra);
    while (b !== escolhida()) { b = escolhida(); img = await carregar(b.dataset.pedra); }
    textura(img);
    palco.classList.add('viva');
    desenhar(); acordar();
    botoes.forEach(o => carregar(o.dataset.pedra).catch(() => {})); // deixa as outras prontas
  }

  function desenhar(){
    const e = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(tela.clientWidth*e), h = Math.round(tela.clientHeight*e);
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const c = Math.cos(giro), s = Math.sin(giro), C = Math.cos(inclina), S = Math.sin(inclina);
    // eixo inclinado na tela
    const k = Math.cos(EIXO), q = Math.sin(EIXO), z = (x,y,w) => [k*x-q*y, q*x+k*y, w];
    gl.uniformMatrix3fv(locais.rot,false,[...z(c,S*s,-C*s), ...z(0,C,S), ...z(s,-S*c,C*c)]);
    gl.uniform1f(locais.asp,w/h);
    gl.drawElements(gl.TRIANGLES,total,gl.UNSIGNED_INT,0);
  }
  function passo(t){
    quadro = 0;
    const dt = Math.min((t-antes)/1000,.05); antes = t;
    if (alvo !== null) { giro += (alvo-giro)*Math.min(1,4*dt); if (Math.abs(alvo-giro) < .02) alvo = null; }
    else if (!arrasta) { giro += ((calmo.matches ? 0 : ritmo()) + impulso)*dt; impulso *= Math.exp(-2.5*dt); }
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
    // sem 3D neste aparelho: mostra a foto da chapa escolhida
    if (palco.classList.contains('parada')) { palco.querySelector('img').src = b.dataset.pedra; return; }
    if (!palco.classList.contains('viva')) return;
    try { 
      const img = await carregar(b.dataset.pedra);
      if (b.getAttribute('aria-pressed') !== 'true') return; // já escolheram outra
      textura(img);
      // vira o corte polido para a frente
      const frente = FRENTE + Math.round((giro-FRENTE)/(2*Math.PI))*2*Math.PI;
      impulso = 0;
      if (calmo.matches) giro = frente; else alvo = frente;
      desenhar(); acordar();
     } catch {}
  }));

  let comecou = false;
  new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    if (visivel && !comecou) { comecou = true; iniciar().catch(x => { locais = null; palco.classList.remove('viva'); palco.classList.add('parada'); if (x && x.message) console.warn('Rocha 3D:',x.message); }); }
    if (calmo.matches && !locais) giro = FRENTE;
    antes = performance.now(); acordar();
  },{rootMargin:'200px 0px'}).observe(palco);
})();
