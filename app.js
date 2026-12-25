"use strict";

const sourceFiles = [
  "solution.py", "verify.py", "test_task.py", "TASK.md", "Dockerfile",
  "sample.json", "expected.json", "README.md"
];

async function loadSource(name) {
  const response = await fetch("./" + name);
  if (!response.ok) throw new Error(name + " failed to load");
  return [name, await response.text()];
}

document.getElementById('download').onclick = () => {
  window.location.href = "https://github.com/wayneljw0616/rock-ultrasound/archive/refs/heads/main.zip";
};

Promise.all(sourceFiles.map(loadSource))
  .then(items => render(Object.fromEntries(items)))
  .catch(() => {
    document.getElementById('plot').textContent =
      '未能加载示例文件。请在项目根目录运行 python -m http.server 8000 --bind 127.0.0.1 并访问 http://127.0.0.1:8000/。';
  });

function render(files) {
  const el=id=>document.getElementById(id);
  const batch=JSON.parse(files["sample.json"]);
  const centered=xs=>{const mean=xs.reduce((a,b)=>a+b,0)/xs.length;return xs.map(x=>x-mean)};
  const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  function pick(signal){
    const t=centered(batch.template), m=t.length;
    for(let i=batch.gate[0];i<batch.gate[1]&&i+m<=signal.length;i++){
      let w=centered(signal.slice(i,i+m)), energy=dot(w,w);
      if(Math.sqrt(energy/m)<.05)continue;
      if(Math.abs(dot(t,w))/Math.sqrt(dot(t,t)*energy)>=.97)return i;
    }
    return null;
  }
  const baseline={};
  const rows=batch.records.slice().sort((a,b)=>a.specimen.localeCompare(b.specimen)||a.step-b.step).map(r=>{
    const index=pick(r.samples), length=r.length_mm-r.shortening_mm;
    const time=index===null?null:index*batch.dt_us-batch.delay_us;
    const status=index===null?'no_signal':time<=0?'bad_time':'ok';
    const velocity_m_s=status==='ok'?1000*length/time:null;
    if(status==='ok')baseline[r.specimen]??=velocity_m_s;
    const change_pct=status==='ok'?100*(velocity_m_s/baseline[r.specimen]-1):null;
    return {...r,index,status,velocity_m_s,change_pct,length,time};
  });
  const notes=[
   '第 74 点附近的回波更强，但第 45 点已满足匹配条件。用后一个脉冲计算会低估波速。',
   '脉冲极性反转。相关系数取绝对值后仍能识别。校正试样缩短量后，波速比初始值高 5%。',
   '信号太弱，没有窗口同时通过幅值和相关性检查。这条记录不参与波速计算。',
   '搜索范围之前也有一个脉冲。程序跳过这段干扰，选取第 49 点，波速比初始值低 10%。',
   '首个匹配的到达时间恰好等于仪器延迟。校准后时间为零，不能计算波速，也不改用更晚的回波。',
   '上一步传播时间无效。这是 R2 的首个有效结果，用作 R2 独立的波速基准。',
   '试样已缩短 0.6 mm。将当前长度 79.4 mm 除以 25 μs，得到 3176 m/s。'
  ];
  let current=0;
  function draw(){
    const r=rows[current], root=el('plot'), W=Math.max(220,root.clientWidth),H=root.clientHeight,L=33,R=W-14,T=34,B=H-28;
    const x=i=>L+i/99*(R-L), y=a=>B-(a+1)/3.2*(B-T);
    const txt=(xx,yy,t,anchor='middle',color='currentColor')=>'<text x="'+xx+'" y="'+yy+'" text-anchor="'+anchor+'" fill="'+color+'">'+t+'</text>';
    const rect=(i,j,c)=>'<rect x="'+x(i)+'" width="'+(x(j)-x(i))+'" y="'+T+'" height="'+(B-T)+'" fill="'+c+'"/>';
    let svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+r.specimen+' 加载步 '+r.step+' 合成超声波形" viewBox="0 0 '+W+' '+H+'">';
    svg+=rect(0,5,'#edf1f4')+rect(85,99,'#edf1f4');
    if(r.index!==null)svg+=rect(r.index,r.index+batch.template.length,'#c3f2e3');
    for(let v=-1;v<=2;v++)svg+='<path d="M'+L+' '+y(v)+'H'+R+'" stroke="#dbe5e8"/>'+txt(L-8,y(v)+4,v,'end');
    for(let i=0;i<=80;i+=20)svg+='<path d="M'+x(i)+' '+T+'V'+B+'" stroke="#e2eaee" stroke-dasharray="3 4"/>'+txt(x(i),H-7,i);
    svg+=txt(0,19,'幅值','start')+txt(R,H-7,'下标','end');
    if(r.index!==null){
      svg+='<path d="M'+x(r.index)+' '+(T-4)+'V'+B+'" stroke="#047560" stroke-width="1.5" stroke-dasharray="4 4"/>';
      svg+=txt(Math.max(100,x(r.index)),20,'起点 '+r.index,'middle','#006d5b');
    } else svg+=txt((L+R)/2,20,'无有效脉冲','middle','#935224');
    svg+='<polyline points="'+r.samples.map((v,i)=>x(i)+','+y(v)).join(' ')+'" fill="none" stroke="#1c5376" stroke-width="2.3" stroke-linejoin="round"/>';
    root.innerHTML=svg+'</svg>';
  }
  function show(i){
    current=i;
    const r=rows[i], ok=r.status==='ok';
    [...el('steps').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    el('which').textContent='试样 '+r.specimen+'　/　加载步 '+r.step;
    el('value').innerHTML=ok?Math.round(r.velocity_m_s)+'<small>m/s</small>':'<span class="invalid">'+(r.status==='no_signal'?'未检出信号':'传播时间无效')+'</span>';
    el('idx').textContent=r.index??'—';
    el('time').textContent=r.time===null?'—':r.time+' μs';
    el('length').textContent=r.length+' mm';
    el('change').textContent=ok?(r.change_pct>0?'+':'')+Number(r.change_pct.toFixed(2))+'%':'—';
    el('explain').textContent=notes[i];
    draw();
  }
  rows.forEach((r,i)=>{
    const b=document.createElement('button');b.textContent=r.specimen+'·'+r.step;
    b.setAttribute('aria-label','试样 '+r.specimen+' 加载步 '+r.step);
    b.onclick=()=>show(i);el('steps').appendChild(b);
  });
  show(0);
  new ResizeObserver(draw).observe(el('plot'));
  const titles=['参考解答','自动验收','单元测试','题目说明','容器配置','输入波形','预期结果','运行说明'];
  const descriptions=['用滑动窗口识别最早匹配的脉冲，按试样计算波速和相对变化。','逐行比对参考值，拒绝字段缺失、非有限数值、顺序错误和越界误差。','包含命令行端到端测试与八项边界及验收测试。','数据格式、首波提取规则、无效状态和误差要求。','使用 Python 3.12 基础镜像，默认以非特权用户运行测试。','两块试样在七个加载步上的合成波形，按乱序输入。','根据预设的脉冲位置和试样长度独立计算的验收值。','项目说明、命令行操作和复现步骤。'];
  const names=Object.keys(files);
  function switchFile(k){
    el('filename').value=names[k];
    el('desc').textContent=descriptions[k];
    [...el('tabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===k)));
    let frag=document.createDocumentFragment();
    files[names[k]].trimEnd().split('\n').forEach((line,i)=>{
      let s=document.createElement('span');s.dataset.n=i+1;
      if(k<3){
        const re=/#.*$|"[^"]*"|'[^']*'|\b(?:import|from|as|def|return|continue|for|while|if|elif|else|in|is|not|and|or|class|with|raise|try|except|None|False|True)\b/g;
        let p=0;
        for(const m of line.matchAll(re)){
          s.append(line.slice(p,m.index));
          let e=document.createElement(m[0][0]==='#'?'i':/^["']/.test(m[0])?'b':'em');e.textContent=m[0];s.append(e);
          p=m.index+m[0].length;
        }
        s.append(line.slice(p));
      }else s.textContent=line;
      frag.appendChild(s);
    });
    el('src').replaceChildren(frag);el('screen').scrollTo(0,0);el('copy').textContent='复制内容';
  }
  names.forEach((n,i)=>{
    el('filename').add(new Option(n,n));
    if(i<4){let b=document.createElement('button');b.textContent=titles[i];b.onclick=()=>switchFile(i);el('tabs').appendChild(b);}
  });
  el('filename').onchange=e=>switchFile(e.target.selectedIndex);
  switchFile(0);
  let reset;
  el('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(files[el('filename').value]);el('copy').textContent='已复制'}
    catch{window.getSelection().selectAllChildren(el('src'));el('copy').textContent='已选中'}
    clearTimeout(reset);reset=setTimeout(()=>el('copy').textContent='复制内容',2200);
  };
}
