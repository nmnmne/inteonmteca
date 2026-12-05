// Lightweight audio-reactive scenes for devices without the WebGL 2 renderer.
(() => {
  'use strict';
  const catalog = [
    {id: 'lite-scope', label: 'Фосфорный осциллограф'},
    {id: 'lite-relief', label: 'Рельеф изолиний'},
    {id: 'lite-orbits', label: 'Орбитальная механика'},
    {id: 'lite-vinyl', label: 'Канавки винила'},
  ];
  const tau = Math.PI * 2;

  function scope(ctx, time, bass, mid, high) {
    ctx.globalCompositeOperation = 'lighter';
    for (let trace = 5; trace >= 0; trace--) {
      const t = time - trace * .072;
      ctx.strokeStyle = trace ? 'rgba(27, 204, 139, .12)' : '#9dffd1';
      ctx.lineWidth = trace ? .003 : .0021;
      ctx.beginPath();
      for (let i = 0; i <= 560; i++) {
        const a = i / 560 * tau;
        const x = .46 * Math.sin(2*a + t*.35) + .12 * mid * Math.sin(7*a + t);
        const y = (.27 + .06*bass) * Math.sin(3*a - t*.19) + (.025 + .03*high) * Math.cos(11*a);
        if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
  }

  function relief(ctx, time, bass, mid) {
    for (let row = 33; row >= 0; row--) {
      const depth = 1 / (1 + row * .105);
      ctx.beginPath();
      for (let i = 0; i <= 125; i++) {
        const x = (i - 62.5) * .034;
        const z = row * .20 + time * .41;
        const ridge = Math.sin(z + 1.8*x) + .41 * Math.cos(5.5*x - .67*z) + .17*Math.sin(10*x + z);
        const y = -.24 + .74*depth - depth*(.12 + bass*.085)*ridge;
        if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.strokeStyle = 'hsl(' + (228 - depth*59 + mid*15) + ' 89% ' + (32 + depth*46) + '%)';
      ctx.lineWidth = .0008 + depth*.002;
      ctx.stroke();
    }
  }

  function orbits(ctx, time, bass, mid, high) {
    ctx.rotate(.19 + .14 * Math.sin(time*.12));
    for (let i = 0; i < 13; i++) {
      const r = .085 + i*.027;
      const tilt = time*.09 + i*.345;
      const flat = .15 + .44*(.5+.5*Math.sin(i*.65 + time*.18));
      const phase = time*(.19 + .62/(1+i*.36)) + i*2.39;
      ctx.save();
      ctx.rotate(tilt);
      ctx.strokeStyle = 'hsla(' + (23 + 1.8*i + high*6) + ',78%,66%,.55)';
      ctx.lineWidth = .0015;
      ctx.beginPath(); ctx.ellipse(0,0,r,r*flat,0,0,tau); ctx.stroke();
      const x = r*Math.cos(phase), y = r*flat*Math.sin(phase);
      ctx.fillStyle = i % 4 === 0 ? '#b9dbfb' : '#ffe3a2';
      ctx.beginPath(); ctx.arc(x,y,.0028+.003*mid+.002*(i%3),0,tau); ctx.fill();
      ctx.restore();
    }
    const glow = ctx.createRadialGradient(0,0,0,0,0,.052+bass*.018);
    glow.addColorStop(0,'#fff6ce'); glow.addColorStop(.24,'#eba95f'); glow.addColorStop(1,'#ed933900');
    ctx.fillStyle = glow; ctx.fillRect(-.08,-.08,.16,.16);
  }

  function vinyl(ctx, time, bass, mid, high) {
    ctx.rotate(-.27);
    ctx.scale(1.38,.83);
    for (let i = 0; i < 64; i++) {
      const r = .055 + i*.006;
      ctx.beginPath();
      for (let j = 0; j <= 112; j++) {
        const a = j / 112 * tau;
        const cut = Math.pow(.5+.5*Math.cos(a*2 - time*.25), 6);
        const d = r + cut*(.003 + mid*.011)*Math.sin(7*a-i*.24-time*.7)
                    + bass*.003*Math.cos(3*a+time*.31);
        const x=d*Math.cos(a), y=d*Math.sin(a);
        if (!j) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      const glint = .5+.5*Math.cos(i*.19 - time*.32);
      ctx.strokeStyle = 'hsl(' + (276 + i*.87 + high*9) + ' ' + (40 + 39*glint) + '% ' + (22 + 52*glint) + '%)';
      ctx.lineWidth = .0018;
      ctx.stroke();
    }
  }

  const scenes = [scope, relief, orbits, vinyl];
  function create(canvas) {
    const ctx = canvas.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('Canvas 2D недоступен');
    let scene = null, time = 0;
    return {
      async setPreset(entry) {
        scene = scenes[catalog.findIndex(item => item.id === entry.id)];
        time = 0;
        return Boolean(scene);
      },
      resize(w, h) {
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
      },
      render(delta) {
        if (!scene) return false;
        const bands = window.inteonAudioBands.read(), w = canvas.width, h = canvas.height;
        time += Math.min(.12, delta) * (1 + bands.bass*.4);
        ctx.fillStyle = '#070911'; ctx.fillRect(0,0,w,h);
        ctx.save(); ctx.translate(w/2,h/2);
        const size = Math.min(w*1.14,h);
        ctx.scale(size,size);
        try { scene(ctx,time,bands.bass,bands.mid,bands.high); }
        finally { ctx.restore(); }
        return true;
      },
      dispose() { scene = null; canvas.width = canvas.height = 1; },
    };
  }
  window.InteonMilkDropLite = {catalog, create};
})();
