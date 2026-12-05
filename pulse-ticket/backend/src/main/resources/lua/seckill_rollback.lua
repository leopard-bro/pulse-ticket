-- Idempotent seckill stock rollback & seat release
-- KEYS[1]: seckill:stock:{slotId}
-- KEYS[2]: seckill:users:{slotId}
-- KEYS[3]: seckill:rollback:{slotId}
-- ARGV[1]: idCardHash
-- ARGV[2]: orderNo
-- Return:
--   1 : rolled back successfully
--   0 : already rolled back for this orderNo (idempotent no-op)
--  -1 : stock key expired/absent (no rollback needed)

local stockKey = KEYS[1]
local usersKey = KEYS[2]
local rollbackKey = KEYS[3]
local idCardHash = ARGV[1]
local orderNo = ARGV[2]

if (redis.call('EXISTS', stockKey) == 0) then
    return -1
end

if (redis.call('SISMEMBER', rollbackKey, orderNo) == 1) then
    return 0
end

redis.call('SADD', rollbackKey, orderNo)
redis.call('INCR', stockKey)
redis.call('SREM', usersKey, idCardHash)
return 1
