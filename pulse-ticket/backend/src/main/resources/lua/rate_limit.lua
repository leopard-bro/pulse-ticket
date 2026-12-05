-- Atomic window rate limiter
-- KEYS[1]: ratelimit:{scope}:{identity}
-- ARGV[1]: maxRequests
-- ARGV[2]: windowMillis
-- Return: 1 allowed, 0 rejected

local key = KEYS[1]
local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])

local current = redis.call('INCR', key)
if (current == 1) then
    redis.call('PEXPIRE', key, windowMs)
end

if (current > limit) then
    return 0
end
return 1
