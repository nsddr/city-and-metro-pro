(module
  (func (export "align_zone") (param i32 i32) (result i32)
    local.get 0
    local.get 1
    i32.add
    i32.const 1
    i32.sub
    local.get 1
    i32.div_u
    local.get 1
    i32.mul))