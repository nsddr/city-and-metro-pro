

(module
  
  
  
  
  
  (memory (export "memory") 216)

  
  
  
  (func (export "stroke_run")
    (param $bw i32) (param $bh i32)
    (param $x0 i32) (param $y0 i32)
    (param $ax f64) (param $ay f64)
    (param $bx f64) (param $by f64)
    (param $r2 f64) (param $ox f64) (param $oy f64)
    (param $val i32)
    (local $dx f64) (local $dy f64) (local $len f64)
    (local $x i32) (local $y i32)
    (local $px f64) (local $py f64)
    (local $t f64) (local $qx f64) (local $qy f64)
    (local $d2 f64) (local $idx i32)

    (local.set $dx (f64.sub (local.get $bx) (local.get $ax)))
    (local.set $dy (f64.sub (local.get $by) (local.get $ay)))
    (local.set $len (f64.add
      (f64.mul (local.get $dx) (local.get $dx))
      (f64.mul (local.get $dy) (local.get $dy))))

    (local.set $y (i32.const 0))
    (block $yend
      (loop $yloop
        (br_if $yend (i32.ge_s (local.get $y) (local.get $bh)))
        (local.set $x (i32.const 0))
        (block $xend
          (loop $xloop
            (br_if $xend (i32.ge_s (local.get $x) (local.get $bw)))

            
            (local.set $px (f64.add
              (f64.convert_i32_s (i32.add (local.get $x) (local.get $x0)))
              (f64.const 0.5)))
            (local.set $py (f64.add
              (f64.convert_i32_s (i32.add (local.get $y) (local.get $y0)))
              (f64.const 0.5)))

            
            (if (f64.gt (local.get $len) (f64.const 0))
              (then
                (local.set $t (f64.div
                  (f64.add
                    (f64.mul (f64.sub (local.get $px) (local.get $ax)) (local.get $dx))
                    (f64.mul (f64.sub (local.get $py) (local.get $ay)) (local.get $dy)))
                  (local.get $len))))
              (else
                (local.set $t (f64.const 0))))

            
            (if (f64.lt (local.get $t) (f64.const 0))
              (then (local.set $t (f64.const 0))))
            (if (f64.gt (local.get $t) (f64.const 1))
              (then (local.set $t (f64.const 1))))

            
            (local.set $qx (f64.sub
              (f64.add
                (f64.sub (local.get $ax) (local.get $ox))
                (f64.mul (local.get $dx) (local.get $t)))
              (f64.sub (local.get $px) (local.get $ox))))
            
            (local.set $qy (f64.sub
              (f64.add
                (f64.sub (local.get $ay) (local.get $oy))
                (f64.mul (local.get $dy) (local.get $t)))
              (f64.sub (local.get $py) (local.get $oy))))

            (local.set $d2 (f64.add
              (f64.mul (local.get $qx) (local.get $qx))
              (f64.mul (local.get $qy) (local.get $qy))))
            (if (f64.le (local.get $d2) (local.get $r2))
              (then
                (local.set $idx (i32.add
                  (i32.mul (local.get $y) (local.get $bw))
                  (local.get $x)))
                (i32.store8 (local.get $idx) (local.get $val))))

            (local.set $x (i32.add (local.get $x) (i32.const 1)))
            (br $xloop)))
        (local.set $y (i32.add (local.get $y) (i32.const 1)))
        (br $yloop)))
  )

  (func $sdf_pass (param $arr i32) (param $fw i32) (param $fh i32)
    (local $x i32) (local $y i32) (local $i i32) (local $addr i32)
    (local $v f64) (local $cand f64) (local $up i32)

    
    (local.set $y (i32.const 0))
    (block $yend1
      (loop $yloop1
        (br_if $yend1 (i32.ge_s (local.get $y) (local.get $fh)))
        (local.set $x (i32.const 0))
        (block $xend1
          (loop $xloop1
            (br_if $xend1 (i32.ge_s (local.get $x) (local.get $fw)))
            (local.set $i (i32.add
              (i32.mul (local.get $y) (local.get $fw))
              (local.get $x)))
            (local.set $addr (i32.add (local.get $arr) (i32.shl (local.get $i) (i32.const 2))))
            (local.set $v (f64.promote_f32 (f32.load (local.get $addr))))

            
            (if (i32.gt_s (local.get $x) (i32.const 0))
              (then
                (local.set $cand (f64.add
                  (f64.promote_f32 (f32.load (i32.sub (local.get $addr) (i32.const 4))))
                  (f64.const 1)))
                (local.set $v (f64.min (local.get $v) (local.get $cand)))))

            
            (if (i32.gt_s (local.get $y) (i32.const 0))
              (then
                (local.set $up (i32.sub (local.get $addr) (i32.shl (local.get $fw) (i32.const 2))))
                (local.set $cand (f64.add
                  (f64.promote_f32 (f32.load (local.get $up)))
                  (f64.const 1)))
                (local.set $v (f64.min (local.get $v) (local.get $cand)))
                (if (i32.gt_s (local.get $x) (i32.const 0))
                  (then
                    (local.set $cand (f64.add
                      (f64.promote_f32 (f32.load (i32.sub (local.get $up) (i32.const 4))))
                      (f64.const 1.4142)))
                    (local.set $v (f64.min (local.get $v) (local.get $cand)))))
                (if (i32.lt_s (local.get $x) (i32.sub (local.get $fw) (i32.const 1)))
                  (then
                    (local.set $cand (f64.add
                      (f64.promote_f32 (f32.load (i32.add (local.get $up) (i32.const 4))))
                      (f64.const 1.4142)))
                    (local.set $v (f64.min (local.get $v) (local.get $cand)))))))

            (f32.store (local.get $addr) (f32.demote_f64 (local.get $v)))
            (local.set $x (i32.add (local.get $x) (i32.const 1)))
            (br $xloop1)))
        (local.set $y (i32.add (local.get $y) (i32.const 1)))
        (br $yloop1)))

    
    (local.set $y (i32.sub (local.get $fh) (i32.const 1)))
    (block $yend2
      (loop $yloop2
        (br_if $yend2 (i32.lt_s (local.get $y) (i32.const 0)))
        (local.set $x (i32.sub (local.get $fw) (i32.const 1)))
        (block $xend2
          (loop $xloop2
            (br_if $xend2 (i32.lt_s (local.get $x) (i32.const 0)))
            (local.set $i (i32.add
              (i32.mul (local.get $y) (local.get $fw))
              (local.get $x)))
            (local.set $addr (i32.add (local.get $arr) (i32.shl (local.get $i) (i32.const 2))))
            (local.set $v (f64.promote_f32 (f32.load (local.get $addr))))

            
            (if (i32.lt_s (local.get $x) (i32.sub (local.get $fw) (i32.const 1)))
              (then
                (local.set $cand (f64.add
                  (f64.promote_f32 (f32.load (i32.add (local.get $addr) (i32.const 4))))
                  (f64.const 1)))
                (local.set $v (f64.min (local.get $v) (local.get $cand)))))

            
            (if (i32.lt_s (local.get $y) (i32.sub (local.get $fh) (i32.const 1)))
              (then
                (local.set $up (i32.add (local.get $addr) (i32.shl (local.get $fw) (i32.const 2))))
                (local.set $cand (f64.add
                  (f64.promote_f32 (f32.load (local.get $up)))
                  (f64.const 1)))
                (local.set $v (f64.min (local.get $v) (local.get $cand)))
                (if (i32.lt_s (local.get $x) (i32.sub (local.get $fw) (i32.const 1)))
                  (then
                    (local.set $cand (f64.add
                      (f64.promote_f32 (f32.load (i32.add (local.get $up) (i32.const 4))))
                      (f64.const 1.4142)))
                    (local.set $v (f64.min (local.get $v) (local.get $cand)))))
                (if (i32.gt_s (local.get $x) (i32.const 0))
                  (then
                    (local.set $cand (f64.add
                      (f64.promote_f32 (f32.load (i32.sub (local.get $up) (i32.const 4))))
                      (f64.const 1.4142)))
                    (local.set $v (f64.min (local.get $v) (local.get $cand)))))))

            (f32.store (local.get $addr) (f32.demote_f64 (local.get $v)))
            (local.set $x (i32.sub (local.get $x) (i32.const 1)))
            (br $xloop2)))
        (local.set $y (i32.sub (local.get $y) (i32.const 1)))
        (br $yloop2)))
  )

  (func (export "sdf_run") (param $n i32) (param $fw i32) (param $fh i32) (result i32)
    (local $i i32) (local $addr i32) (local $m i32)
    (local $fb f64) (local $fa f64)
    (local $A i32) (local $B i32) (local $O i32)
    (local.set $A (i32.const 1048576))
    (local.set $B (i32.const 5242880))
    (local.set $O (i32.const 9437184))

    
    (local.set $i (i32.const 0))
    (block $init_end
      (loop $init_loop
        (br_if $init_end (i32.ge_s (local.get $i) (local.get $n)))
        (local.set $m (i32.load8_u (local.get $i)))
        (if (i32.gt_s (local.get $m) (i32.const 0))
          (then
            (local.set $fa (f64.const 0))
            (local.set $fb (f64.const 1000000000)))
          (else
            (local.set $fa (f64.const 1000000000))
            (local.set $fb (f64.const 0))))
        (local.set $addr (i32.add (local.get $A) (i32.shl (local.get $i) (i32.const 2))))
        (f32.store (local.get $addr) (f32.demote_f64 (local.get $fa)))
        (local.set $addr (i32.add (local.get $B) (i32.shl (local.get $i) (i32.const 2))))
        (f32.store (local.get $addr) (f32.demote_f64 (local.get $fb)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $init_loop)))

    (call $sdf_pass (local.get $A) (local.get $fw) (local.get $fh))
    (call $sdf_pass (local.get $B) (local.get $fw) (local.get $fh))

    
    (local.set $i (i32.const 0))
    (block $out_end
      (loop $out_loop
        (br_if $out_end (i32.ge_s (local.get $i) (local.get $n)))
        (local.set $m (i32.load8_u (local.get $i)))
        (if (i32.gt_s (local.get $m) (i32.const 0))
          (then
            (local.set $addr (i32.add (local.get $B) (i32.shl (local.get $i) (i32.const 2))))
            (local.set $fb (f64.sub (f64.promote_f32 (f32.load (local.get $addr))) (f64.const 0.5)))
            (local.set $fa (f64.neg (local.get $fb))))
          (else
            (local.set $addr (i32.add (local.get $A) (i32.shl (local.get $i) (i32.const 2))))
            (local.set $fa (f64.sub (f64.promote_f32 (f32.load (local.get $addr))) (f64.const 0.5)))))
        (local.set $addr (i32.add (local.get $O) (i32.shl (local.get $i) (i32.const 2))))
        (f32.store (local.get $addr) (f32.demote_f64 (local.get $fa)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $out_loop)))
    (i32.const 9437184))
)