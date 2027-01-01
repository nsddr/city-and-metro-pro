// Copied into each road worker; only standard worker globals are used.
function roadKernelWorker(module,G){
  const e=new WebAssembly.Instance(module,{}).exports;
  let ready=false,lastTime=null,ok=true;
  const graph=[
    [0,'outStart',Int32Array], [1,'outArc',Int32Array], [2,'arcFrom',Int32Array],
    [3,'csrTo',Int32Array], [4,'csrKm',Float64Array], [5,'start',Int32Array],
    [6,'nodes',Int32Array], [7,'times',Float64Array], [8,'km',Float64Array], [9,'comp',Int32Array],
    [18,'zx',Float32Array], [19,'zy',Float32Array],
  ];
  function configure(){
    if(!e.init(G.nN,G.nA,G.Z,G.nodes.length)) throw Error('Road kernel capacity');
    for(const [id,key,Type] of graph){
      const src=key==='comp'?G.comp:key==='csrKm'?G.csrKm:G[key];
      if(!src){
        if(key==='comp'){const v=new Type(e.memory.buffer,e.ptr(id),G.nN);v.fill(-1);continue;}
        if(key==='zx'||key==='zy'){const v=new Type(e.memory.buffer,e.ptr(id),G.Z);v.fill(0);continue;}
        throw Error('Road kernel graph '+key);
      }
      const view=new Type(e.memory.buffer,e.ptr(id),src.length);
      view.set(src);
    }
    ready=true;
  }
  return {solve(m){
    try{
      if(!ok)throw Error('Road kernel failed');
      if(!ready)configure();
      const rows=m.origins.length, total=m.tDest.length;
      if(!e.reserve(rows,total)) throw Error('Road kernel rows');
      const mem=e.memory.buffer;
      const origins=new Int32Array(mem,e.ptr(11),rows); origins.set(m.origins);
      const starts=new Int32Array(mem,e.ptr(12),rows+1); starts.set(m.tStart);
      const dests=new Int32Array(mem,e.ptr(13),total); dests.set(m.tDest);
      const dem=new Float32Array(mem,e.ptr(14),total); dem.set(m.dem);
      const share=new Uint8Array(mem,e.ptr(20),rows);
      if(m.share)share.set(m.share); else share.fill(0);
      const time=new Float32Array(mem,e.ptr(10),G.nA);
      const changed=m.time!==lastTime;
      if(changed){time.set(m.time);}
      if(!e.solve(rows,total,G.kmC,changed?1:0)) throw Error('Road kernel input');
      if(changed)lastTime=m.time;
      const rowsT=new Float32Array(mem,e.ptr(15),total).slice();
      const rowsK=new Float32Array(mem,e.ptr(16),total).slice();
      const aux=new Float32Array(mem,e.ptr(17),G.nA).slice();
      return {rowsT,rowsK,aux};
    }catch(err){ok=false;ready=false;throw err;}
  }};
}
