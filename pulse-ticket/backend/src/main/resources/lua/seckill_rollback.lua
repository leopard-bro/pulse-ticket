-- Idempotent seckill stock rollback & optional seat release
-- KEYS[1]: seckill:stock:{slotId}
-- KEYS[2]: seckill:users:{slotId}
-- KEYS[3]: seckill:rollback:{slotId}
-- ARGV[1]: idCardHash
-- ARGV[2]: orderNo
-- ARGV[3]: releaseUser ('1' = SREM idCardHash from usersKey; '0' = keep user in usersKey, e.g. DUPLICATE_ACTIVE_BOOKING)
-- ARGV[4]: ttlSeconds (optional; ensures rollbackKey always expires and never leaks)
-- Return:
--   1 : rolled back successfully
--   0 : already rolled back for this orderNo (idempotent no-op)
--  -1 : stock key expired/absent (no rollback needed)

local stockKey = KEYS[1]
local usersKey = KEYS[2]
local rollbackKey = KEYS[3]
local idCardHash = ARGV[1]
local orderNo = ARGV[2]
local releaseUser = ARGV[3] or '1'
local fallbackTtl = tonumber(ARGV[4]) or 172800

if (redis.call('EXISTS', stockKey) == 0) then
    return -1
end

if (redis.call('SISMEMBER', rollbackKey, orderNo) == 1) then
    return 0
end

redis.call('SADD', rollbackKey, orderNo)
if (redis.call('TTL', rollbackKey) < 0) then
    local stockTtl = redis.call('TTL', stockKey)
    redis.call('EXPIRE', rollbackKey, (stockTtl and stockTtl > 0) and stockTtl or fallbackTtl)
end
redis.call('INCR', stockKey)
if (releaseUser ~= '0') then
    redis.call('SREM', usersKey, idCardHash)
end
return 1
