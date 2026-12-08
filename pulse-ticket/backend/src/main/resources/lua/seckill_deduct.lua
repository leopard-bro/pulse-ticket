-- Atomic seckill stock pre-deduction & one-ticket-per-account/ID-card check
-- KEYS[1]: seckill:stock:{slotId}
-- KEYS[2]: seckill:users:{slotId}
-- ARGV[1]: idCardHash
-- ARGV[2]: ttlSeconds (optional; defaults to stockKey TTL or 172800s so usersKey never leaks)
-- Return:
--   1 : success
--  -1 : stock key missing (not warmed up)
--  -2 : sold out (stock <= 0)
--  -3 : duplicate booking (idCardHash already holds a seat for this slot)

local stockKey = KEYS[1]
local usersKey = KEYS[2]
local idCardHash = ARGV[1]
local fallbackTtl = tonumber(ARGV[2]) or 172800

local stock = redis.call('GET', stockKey)
if (not stock) then
    return -1
end

if (redis.call('SISMEMBER', usersKey, idCardHash) == 1) then
    return -3
end

if (tonumber(stock) <= 0) then
    return -2
end

redis.call('DECR', stockKey)
redis.call('SADD', usersKey, idCardHash)
if (redis.call('TTL', usersKey) < 0) then
    local stockTtl = redis.call('TTL', stockKey)
    redis.call('EXPIRE', usersKey, (stockTtl and stockTtl > 0) and stockTtl or fallbackTtl)
end
return 1
