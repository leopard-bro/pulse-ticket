-- Atomic seckill slot warmup (replaces non-atomic SET + DEL + SADD sequence)
-- KEYS[1]: seckill:stock:{slotId}
-- KEYS[2]: seckill:users:{slotId}
-- KEYS[3]: seckill:rollback:{slotId}
-- ARGV[1]: availableStock
-- ARGV[2]: ttlSeconds
-- ARGV[3..N]: active idCardHashes currently holding UNPAID/PAID/CHECKED_IN orders

local stockKey = KEYS[1]
local usersKey = KEYS[2]
local rollbackKey = KEYS[3]
local availableStock = ARGV[1]
local ttl = tonumber(ARGV[2])

redis.call('DEL', usersKey, rollbackKey)

local totalArgs = #ARGV
if totalArgs >= 3 then
    local chunkSize = 1000
    for i = 3, totalArgs, chunkSize do
        local j = math.min(i + chunkSize - 1, totalArgs)
        redis.call('SADD', usersKey, unpack(ARGV, i, j))
    end
    if ttl and ttl > 0 then
        redis.call('EXPIRE', usersKey, ttl)
    end
end

if ttl and ttl > 0 then
    redis.call('SET', stockKey, availableStock, 'EX', ttl)
else
    redis.call('SET', stockKey, availableStock)
end

return 1
