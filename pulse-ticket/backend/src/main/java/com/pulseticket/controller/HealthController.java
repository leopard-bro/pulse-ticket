package com.pulseticket.controller;

import com.pulseticket.common.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@Tag(name = "系统健康与可观测性")
@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final JdbcTemplate jdbcTemplate;
    private final ObjectProvider<StringRedisTemplate> redisTemplateProvider;
    private final ObjectProvider<ConnectionFactory> rabbitConnectionFactoryProvider;

    public HealthController(JdbcTemplate jdbcTemplate,
                            ObjectProvider<StringRedisTemplate> redisTemplateProvider,
                            ObjectProvider<ConnectionFactory> rabbitConnectionFactoryProvider) {
        this.jdbcTemplate = jdbcTemplate;
        this.redisTemplateProvider = redisTemplateProvider;
        this.rabbitConnectionFactoryProvider = rabbitConnectionFactoryProvider;
    }

    @Operation(summary = "检查 MySQL、Redis、RabbitMQ 三组件连通性")
    @GetMapping
    public ApiResult<Map<String, Object>> health() {
        Map<String, Object> components = new LinkedHashMap<>();
        boolean mysqlUp = checkMysql();
        boolean redisUp = checkRedis();
        boolean rabbitUp = checkRabbit();

        components.put("mysql", mysqlUp ? "UP" : "DOWN");
        components.put("redis", redisUp ? "UP" : "DOWN");
        components.put("rabbitmq", rabbitUp ? "UP" : "DOWN");

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("status", (mysqlUp && redisUp && rabbitUp) ? "UP" : "DEGRADED");
        payload.put("components", components);
        return ApiResult.ok(payload);
    }

    private boolean checkMysql() {
        try {
            Integer one = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return Integer.valueOf(1).equals(one);
        } catch (Exception ex) {
            return false;
        }
    }

    private boolean checkRedis() {
        try {
            StringRedisTemplate template = redisTemplateProvider.getIfAvailable();
            if (template == null || template.getConnectionFactory() == null) {
                return false;
            }
            try (RedisConnection conn = template.getConnectionFactory().getConnection()) {
                return "PONG".equalsIgnoreCase(conn.ping());
            }
        } catch (Exception ex) {
            return false;
        }
    }

    private boolean checkRabbit() {
        try {
            ConnectionFactory factory = rabbitConnectionFactoryProvider.getIfAvailable();
            if (factory == null) {
                return false;
            }
            try (var conn = factory.createConnection()) {
                return conn.isOpen();
            }
        } catch (Exception ex) {
            return false;
        }
    }
}
