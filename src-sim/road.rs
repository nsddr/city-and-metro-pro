//! Exact counterpart of sim.js carTree/carOriginRow for sparse block demands.
//! Keeps the JS early-stop / per-origin destination registry semantics bit for bit.
use std::cell::RefCell;
const INF: f64 = 1e30;
#[inline(always)] fn get<T:Copy>(a:&[T],i:usize)->T {debug_assert!(i<a.len());unsafe{*a.get_unchecked(i)}}
#[inline(always)] fn set<T>(a:&mut[T],i:usize,v:T) {debug_assert!(i<a.len());unsafe{*a.get_unchecked_mut(i)=v;}}
struct Road {
    out_start: Vec<i32>, out_arc: Vec<i32>, arc_from: Vec<i32>, csr_to: Vec<i32>, csr_km: Vec<f64>, comp: Vec<i32>,
    start: Vec<i32>, nodes: Vec<i32>, times: Vec<f64>, km: Vec<f64>,
    zx: Vec<f32>, zy: Vec<f32>,
    time: Vec<f32>, t_p: Vec<f32>, share: Vec<u8>,
    origins: Vec<i32>, t_start: Vec<i32>, t_dest: Vec<i32>, dem: Vec<f32>, rows_t: Vec<f32>, rows_k: Vec<f32>, aux: Vec<f32>,
    dist: Vec<f64>, dkm: Vec<f32>, pred: Vec<i32>, order: Vec<u32>, acc: Vec<f64>,
    heap_k: Vec<f64>, heap_v: Vec<u32>, mark: Vec<i32>, head: Vec<i32>,
    l_next: Vec<i32>, l_dest: Vec<i32>, l_t: Vec<f64>,
    d_best: Vec<f64>, d_left: Vec<i32>, d_min_t: Vec<f64>, d_res: Vec<u8>, d_stamp: Vec<i32>,
    stamp: i32, n_d: usize, n_l: usize, z: usize, validated: bool,
}
impl Road {
    fn new(nn: usize, na: usize, z: usize, nc: usize) -> Self {
        Self {
            out_start: vec![0;nn+1], out_arc: vec![0;na], arc_from: vec![0;na], csr_to: vec![0;na], csr_km: vec![0.;na], comp: vec![-1;nn],
            start: vec![0;z+1], nodes: vec![0;nc], times: vec![0.;nc], km: vec![0.;nc],
            zx: vec![0.;z], zy: vec![0.;z],
            time: vec![0.;na], t_p: vec![0.;na], share: Vec::new(),
            origins: Vec::new(), t_start: Vec::new(), t_dest: Vec::new(), dem: Vec::new(), rows_t: Vec::new(), rows_k: Vec::new(), aux: vec![0.;na],
            dist: vec![INF;nn], dkm: vec![0.;nn], pred: vec![0;nn], order: vec![0;nn], acc: vec![0.;nn],
            heap_k: vec![0.;na+nc+4], heap_v: vec![0;na+nc+4], mark: vec![0;nn], head: vec![0;nn],
            l_next: vec![0;nc], l_dest: vec![0;nc], l_t: vec![0.;nc],
            d_best: vec![0.;z], d_left: vec![0;z], d_min_t: vec![0.;z], d_res: vec![0;z], d_stamp: vec![0;z],
            stamp: 0, n_d: 0, n_l: 0, z, validated: false,
        }
    }
    fn validate(&self)->bool {
        let nn=self.dist.len() as i32; let na=self.time.len() as i32; let nc=self.nodes.len() as i32;
        let ranges=|a:&[i32],end:i32|a.first()==Some(&0)&&a.last()==Some(&end)&&a.windows(2).all(|p|p[0]>=0&&p[0]<=p[1]);
        let gi=|v:i32,n:i32|v>=0&&v<n;
        ranges(&self.out_start,na)&&ranges(&self.start,nc)
            && self.out_arc.iter().all(|&i|gi(i,na))
            && self.csv_to_ok(&self.csr_to,nn)
            && self.arc_from.iter().all(|&i|gi(i,nn))
            && self.nodes.iter().all(|&i|gi(i,nn))
            && self.csr_km.iter().chain(&self.times).chain(&self.km).all(|v|v.is_finite()&&*v>=0.)
    }
    fn csv_to_ok(&self,a:&[i32],nn:i32)->bool {a.iter().all(|&i|i>=0&&i<nn)}
    #[inline(always)]
    fn push(&mut self, count: &mut usize, key: f64, val: u32) {
        let mut i=*count; *count+=1;
        while i>0 { let p=(i-1)>>1; let k=get(&self.heap_k,p); if k<=key {break;} let v=get(&self.heap_v,p); set(&mut self.heap_k,i,k); set(&mut self.heap_v,i,v); i=p; }
        set(&mut self.heap_k,i,key); set(&mut self.heap_v,i,val);
    }
    #[inline(always)]
    fn tree(&mut self, origin: usize) -> usize {
        self.dist.fill(INF);
        let mut count=0usize;
        for k in get(&self.start,origin) as usize..get(&self.start,origin+1) as usize {
            let v=get(&self.nodes,k) as usize; let t=get(&self.times,k);
            if t<get(&self.dist,v) {set(&mut self.dist,v,t); set(&mut self.dkm,v,get(&self.km,k) as f32); set(&mut self.pred,v,-1); self.push(&mut count,t,v as u32);}
        }
        let mut no=0usize; let mut open=self.n_d; let mut unreached=self.n_d; let mut next_check=0.0f64;
        while count>0 {
            let u=get(&self.heap_v,0) as usize; let du=get(&self.heap_k,0); count-=1;
            if count>0 {
                let key=get(&self.heap_k,count); let val=get(&self.heap_v,count); let mut i=0;
                loop {
                    let left=i*2+1; if left>=count {break;} let right=left+1;
                    let child=if right<count && get(&self.heap_k,right)<get(&self.heap_k,left) {right} else {left};
                    let ck=get(&self.heap_k,child); if ck>=key {break;}
                    let cv=get(&self.heap_v,child); set(&mut self.heap_k,i,ck); set(&mut self.heap_v,i,cv); i=child;
                }
                set(&mut self.heap_k,i,key); set(&mut self.heap_v,i,val);
            }
            if du>get(&self.dist,u) {continue;}
            set(&mut self.order,no,u as u32); no+=1;
            if get(&self.mark,u)==self.stamp {
                let mut l=get(&self.head,u);
                while l>=0 {
                    let li=l as usize; let j=get(&self.l_dest,li) as usize;
                    if get(&self.d_res,j)==0 {
                        let c=du+get(&self.l_t,li);
                        if c<get(&self.d_best,j) {
                            if get(&self.d_best,j)>=INF {unreached-=1;}
                            set(&mut self.d_best,j,c);
                        }
                        let left=get(&self.d_left,j)-1; set(&mut self.d_left,j,left);
                        if left==0 {set(&mut self.d_res,j,1); open-=1;}
                    }
                    l=get(&self.l_next,li);
                }
            }
            if open==0 {break;}
            if unreached==0 && du>=next_check {
                let mut j=0usize;
                while j<self.n_d {
                    if get(&self.d_res,j)==0 && du+get(&self.d_min_t,j)<=get(&self.d_best,j) {break;}
                    j+=1;
                }
                if j==self.n_d {break;}
                next_check=du+5.0;
            }
            for k in get(&self.out_start,u) as usize..get(&self.out_start,u+1) as usize {
                let v=get(&self.csr_to,k) as usize; let nd=du+get(&self.t_p,k) as f64;
                if nd<get(&self.dist,v) {
                    let dk=(get(&self.dkm,u) as f64+get(&self.csr_km,k)) as f32;
                    set(&mut self.dist,v,nd); set(&mut self.dkm,v,dk); set(&mut self.pred,v,k as i32); self.push(&mut count,nd,v as u32);
                }
            }
        }
        no
    }
    #[inline(always)]
    fn comp_of(&self, o: usize) -> i32 {
        let mut oc=-1i32;
        for k in get(&self.start,o) as usize..get(&self.start,o+1) as usize {
            let c=get(&self.comp,get(&self.nodes,k) as usize);
            if oc<0 {oc=c;} else if c!=oc {return -2;}
        }
        oc
    }
    #[inline(always)]
    fn register(&mut self, skip: usize, oc: i32, q0: usize, q1: usize) {
        let st=self.stamp;
        for q in q0..q1 {
            let d=get(&self.t_dest,q) as usize;
            if d==skip || get(&self.d_stamp,d)==st {continue;}
            let k0=get(&self.start,d) as usize; let k1=get(&self.start,d+1) as usize;
            if k0==k1 {continue;}
            set(&mut self.d_stamp,d,st);
            let first=self.n_l; let j=self.n_d; let mut mt=INF;
            for k in k0..k1 {
                let node=get(&self.nodes,k) as usize;
                if oc>=0 && get(&self.comp,node)!=oc {continue;}
                if get(&self.mark,node)!=st {set(&mut self.mark,node,st); set(&mut self.head,node,-1);}
                let li=self.n_l; self.n_l+=1;
                set(&mut self.l_dest,li,j as i32); set(&mut self.l_t,li,get(&self.times,k));
                let h=get(&self.head,node); set(&mut self.l_next,li,h); set(&mut self.head,node,li as i32);
                let t=get(&self.times,k); if t<mt {mt=t;}
            }
            if self.n_l==first {continue;}
            self.n_d+=1;
            set(&mut self.d_best,j,INF); set(&mut self.d_left,j,(self.n_l-first) as i32);
            set(&mut self.d_min_t,j,mt); set(&mut self.d_res,j,0);
        }
    }
    #[inline(always)]
    fn row(&mut self, o: usize, rep: usize, mem: bool, q0: usize, q1: usize, km_c: f64) {
        for q in q0..q1 {
            let d=get(&self.t_dest,q) as usize;
            if d==o {continue;}
            if mem && d==rep {
                let dx=(get(&self.zx,o) as f64)-(get(&self.zx,d) as f64);
                let dy=(get(&self.zy,o) as f64)-(get(&self.zy,d) as f64);
                let km=(dx*dx+dy*dy).sqrt()*km_c*1.3;
                set(&mut self.rows_t,q,(km/0.4+2.0) as f32); set(&mut self.rows_k,q,km as f32);
                continue;
            }
            let mut best=INF; let mut bk=0.0f64; let mut bn: i32=-1;
            for k in get(&self.start,d) as usize..get(&self.start,d+1) as usize {
                let node=get(&self.nodes,k) as usize;
                let v=get(&self.dist,node)+get(&self.times,k);
                if v<best {best=v; bk=get(&self.dkm,node) as f64+get(&self.km,k); bn=node as i32;}
            }
            if bn<0 || best>=INF {continue;}
            if mem {
                let dxo=(get(&self.zx,o) as f64)-(get(&self.zx,d) as f64);
                let dyo=(get(&self.zy,o) as f64)-(get(&self.zy,d) as f64);
                let dxr=(get(&self.zx,rep) as f64)-(get(&self.zx,d) as f64);
                let dyr=(get(&self.zy,rep) as f64)-(get(&self.zy,d) as f64);
                let dd=((dxo*dxo+dyo*dyo).sqrt()-(dxr*dxr+dyr*dyr).sqrt())*km_c*1.2;
                best=(best*0.3).max(best+dd/0.5);
                bk=(bk*0.3).max(bk+dd);
            }
            set(&mut self.rows_t,q,best as f32); set(&mut self.rows_k,q,bk as f32);
            let x=get(&self.dem,q) as f64;
            if x>0.0 {let node=bn as usize; let a=get(&self.acc,node)+x; set(&mut self.acc,node,a);}
        }
    }
    #[inline(always)]
    fn back(&mut self, no: usize) {
        for q in (0..no).rev() {
            let node=get(&self.order,q) as usize; let a=get(&self.acc,node);
            if a>0.0 {
                let e=get(&self.pred,node);
                if e>=0 {
                    let ei=e as usize; let arc=get(&self.out_arc,ei) as usize;
                    let na=(get(&self.aux,arc) as f64+a) as f32; set(&mut self.aux,arc,na);
                    let from=get(&self.arc_from,arc) as usize;
                    let aa=get(&self.acc,from)+a; set(&mut self.acc,from,aa);
                }
                set(&mut self.acc,node,0.0);
            }
        }
    }
    #[inline(always)]
    fn next_stamp(&mut self) {
        if self.stamp==i32::MAX-1 {self.mark.fill(0); self.d_stamp.fill(0); self.stamp=0;}
        self.stamp+=1; self.n_d=0; self.n_l=0;
    }
    fn solve(&mut self, rows: usize, total: usize, km_c: f64, refresh: i32) -> bool {
        if rows>self.origins.len()||rows>self.t_start.len().saturating_sub(1)||rows>self.share.len()||total>self.t_dest.len()||total>self.rows_t.len()||total>self.rows_k.len()||total>self.dem.len() {return false;}
        if !self.validated {if !self.validate() {return false;} self.validated=true;}
        if self.zx.len()!=self.z||self.zy.len()!=self.z || !km_c.is_finite() || km_c<0.0 {return false;}
        if self.t_start.first()!=Some(&0) || self.t_start.get(rows).copied()!=Some(total as i32) {return false;}
        for i in 0..rows {
            let a=self.t_start[i]; let b=self.t_start[i+1];
            if a<0||b<a||b as usize>total {return false;}
            let o=self.origins[i];
            if o<0||o as usize>=self.z || self.share[i]>1 {return false;}
        }
        for q in 0..total {
            let d=self.t_dest[q];
            if d<0||d as usize>=self.z {return false;}
        }
        if self.time.iter().any(|&t|!t.is_finite()||t<0.0) {return false;}
        self.rows_t[..total].fill(f32::NAN); self.rows_k[..total].fill(f32::NAN); self.aux.fill(0.0);
        if refresh!=0 {
            for k in 0..self.time.len() {
                let a=get(&self.out_arc,k) as usize;
                set(&mut self.t_p,k,get(&self.time,a));
            }
        }
        let mut i=0usize;
        while i<rows {
            let mut j=i+1;
            while j<rows && self.share[j]!=0 {j+=1;}
            if j==i+1 {
                let o=self.origins[i] as usize;
                let q0=self.t_start[i] as usize; let q1=self.t_start[i+1] as usize;
                if get(&self.start,o)!=get(&self.start,o+1) {
                    let oc=self.comp_of(o);
                    self.next_stamp();
                    self.register(o,oc,q0,q1);
                    if self.n_d>0 {
                        let no=self.tree(o);
                        self.row(o,o,false,q0,q1,km_c);
                        self.back(no);
                    }
                }
            } else {
                let rp=self.origins[i] as usize;
                let oc=self.comp_of(rp);
                self.next_stamp();
                for k in i..j {
                    let q0=self.t_start[k] as usize; let q1=self.t_start[k+1] as usize;
                    self.register(rp,oc,q0,q1);
                }
                if self.n_d==0 {
                    for k in i+1..j {
                        let o=self.origins[k] as usize;
                        let q0=self.t_start[k] as usize; let q1=self.t_start[k+1] as usize;
                        for q in q0..q1 {
                            if get(&self.t_dest,q) as usize==rp {self.row(o,rp,true,q,q+1,km_c);}
                        }
                    }
                } else {
                    let no=self.tree(rp);
                    for k in i..j {
                        let o=self.origins[k] as usize;
                        let q0=self.t_start[k] as usize; let q1=self.t_start[k+1] as usize;
                        self.row(o,rp,k>i,q0,q1,km_c);
                    }
                    self.back(no);
                }
            }
            i=j;
        }
        true
    }
}
thread_local! {static ROAD: RefCell<Option<Road>>=const {RefCell::new(None)};}
#[no_mangle]
pub extern "C" fn init(nn: usize, na: usize, z: usize, nc: usize) -> i32 {
    let bytes=(nn as u64)*48+(na as u64)*60+(nc as u64)*56+(z as u64)*80;
    if nn==0||z==0||nn>65536||na>4_000_000||nc>4_000_000||bytes>128*1024*1024 {return 0;}
    ROAD.with_borrow_mut(|r|*r=Some(Road::new(nn,na,z,nc))); 1
}
#[no_mangle]
pub extern "C" fn reserve(rows: usize, total: usize) -> i32 {
    ROAD.with_borrow_mut(|r| {
        let Some(r)=r else{return 0;};
        if rows==0||rows>r.z||total>32_000_000 {return 0;}
        r.origins.resize(rows,0); r.t_start.resize(rows+1,0); r.t_dest.resize(total,0); r.dem.resize(total,0.);
        r.rows_t.resize(total,f32::NAN); r.rows_k.resize(total,f32::NAN); r.share.resize(rows,0);
        1
    })
}
#[no_mangle]
pub extern "C" fn ptr(field: u32) -> usize {
    ROAD.with_borrow_mut(|r| {
        let Some(r)=r else{return 0;};
        match field {
            0=>r.out_start.as_mut_ptr() as usize, 1=>r.out_arc.as_mut_ptr() as usize, 2=>r.arc_from.as_mut_ptr() as usize,
            3=>r.csr_to.as_mut_ptr() as usize, 4=>r.csr_km.as_mut_ptr() as usize, 5=>r.start.as_mut_ptr() as usize,
            6=>r.nodes.as_mut_ptr() as usize, 7=>r.times.as_mut_ptr() as usize, 8=>r.km.as_mut_ptr() as usize, 9=>r.comp.as_mut_ptr() as usize,
            10=>r.time.as_mut_ptr() as usize, 11=>r.origins.as_mut_ptr() as usize, 12=>r.t_start.as_mut_ptr() as usize,
            13=>r.t_dest.as_mut_ptr() as usize, 14=>r.dem.as_mut_ptr() as usize, 15=>r.rows_t.as_mut_ptr() as usize,
            16=>r.rows_k.as_mut_ptr() as usize, 17=>r.aux.as_mut_ptr() as usize,
            18=>r.zx.as_mut_ptr() as usize, 19=>r.zy.as_mut_ptr() as usize, 20=>r.share.as_mut_ptr() as usize, _=>0
        }
    })
}
#[no_mangle]
pub extern "C" fn solve(rows: usize, total: usize, km_c: f64, refresh: i32) -> i32 {ROAD.with_borrow_mut(|r|r.as_mut().is_some_and(|r|r.solve(rows,total,km_c,refresh)) as i32)}
