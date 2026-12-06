-- Atomic scenic spot like/unlike toggle
-- KEYS[1]: spot:like:users:{spotId} (always holds "__INIT__" sentinel once loaded from DB)
-- ARGV[1]: userId
-- ARGV[2]: ttlSeconds
-- Returns {status, likeCount}:
--   status = -1 -> key not loaded yet (caller should hydrate from DB and retry)
--   status =  1 -> liked now
--   status =  0 -> unliked now

local key = KEYS[1]
local userId = ARGV[1]
local ttl = tonumber(ARGV[2])

if (redis.call('EXISTS', key) == 0) then
    return {-1, 0}
end

local liked = 0
if (redis.call('SISMEMBER', key, userId) == 1) then
    redis.call('SREM', key, userId)
    liked = 0
else
    redis.call('SADD', key, userId)
    liked = 1
end

redis.call('EXPIRE', key, ttl)
local total = redis.call('SCARD', key) - 1
if (total < 0) then
    total = 0
end
return {liked, total}
