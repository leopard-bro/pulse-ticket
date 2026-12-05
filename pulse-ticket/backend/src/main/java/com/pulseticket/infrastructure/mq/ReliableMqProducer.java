package com.pulseticket.infrastructure.mq;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.config.RabbitMqConfig;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.mapper.LocalMessageMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Slf4j
@Component
@RequiredArgsConstructor
public class ReliableMqProducer {

    private final RabbitTemplate rabbitTemplate;
    private final LocalMessageMapper localMessageMapper;
    private final ObjectMapper objectMapper;

    @PostConstruct
    public void configureCallbacks() {
        rabbitTemplate.setConfirmCallback((correlationData, ack, cause) -> {
            if (correlationData == null || correlationData.getId() == null) {
                return;
            }
            String msgId = correlationData.getId();
            if (ack) {
                localMessageMapper.markConfirmed(msgId);
                log.debug("RabbitMQ broker confirmed msgId={}", msgId);
            } else {
                log.warn("RabbitMQ broker NACKed msgId={}, cause={}", msgId, cause);
            }
        });

        rabbitTemplate.setReturnsCallback(returned -> log.error(
                "RabbitMQ message unroutable: exchange={}, routingKey={}, replyCode={}, replyText={}",
                returned.getExchange(), returned.getRoutingKey(),
                returned.getReplyCode(), returned.getReplyText()));
    }

    public LocalMessage publishOrderCreate(OrderCreateEvent event) {
        String msgId = "OC-" + event.getOrderNo();
        LocalMessage msg = LocalMessage.builder()
                .msgId(msgId)
                .bizType("ORDER_CREATE")
                .exchangeName(RabbitMqConfig.ORDER_EXCHANGE)
                .routingKey(RabbitMqConfig.ORDER_CREATE_ROUTING_KEY)
                .payloadJson(toJson(event))
                .status(LocalMessage.STATUS_PENDING)
                .retryCount(0)
                .nextRetryTime(LocalDateTime.now().plusSeconds(15))
                .errorReason("")
                .build();
        localMessageMapper.insert(msg);
        dispatch(msg, event);
        return msg;
    }

    public LocalMessage publishOrderCloseDelay(OrderCloseEvent event) {
        String msgId = "OD-" + event.getOrderNo();
        LocalMessage existing = localMessageMapper.selectById(msgId);
        if (existing != null) {
            return existing;
        }
        LocalMessage msg = LocalMessage.builder()
                .msgId(msgId)
                .bizType("ORDER_CLOSE_DELAY")
                .exchangeName(RabbitMqConfig.ORDER_DELAY_EXCHANGE)
                .routingKey(RabbitMqConfig.ORDER_DELAY_ROUTING_KEY)
                .payloadJson(toJson(event))
                .status(LocalMessage.STATUS_PENDING)
                .retryCount(0)
                .nextRetryTime(LocalDateTime.now().plusSeconds(15))
                .errorReason("")
                .build();
        localMessageMapper.insert(msg);
        dispatch(msg, event);
        return msg;
    }

    public boolean republish(LocalMessage msg) {
        try {
            Object payload = deserializePayload(msg);
            dispatchOrThrow(msg, payload);
            return true;
        } catch (Exception ex) {
            log.warn("Republish failed for msgId={}: {}", msg.getMsgId(), ex.getMessage());
            return false;
        }
    }

    private void dispatch(LocalMessage msg, Object payload) {
        try {
            dispatchOrThrow(msg, payload);
        } catch (Exception ex) {
            // Do not fail caller: Outbox record is persisted and OutboxCompensateScheduler will retry
            log.warn("Immediate MQ publish failed for msgId={} (will be retried by Outbox scheduler): {}",
                    msg.getMsgId(), ex.getMessage());
        }
    }

    private void dispatchOrThrow(LocalMessage msg, Object payload) {
        CorrelationData correlationData = new CorrelationData(msg.getMsgId());
        rabbitTemplate.convertAndSend(
                msg.getExchangeName(),
                msg.getRoutingKey(),
                payload,
                message -> {
                    message.getMessageProperties().setDeliveryMode(MessageDeliveryMode.PERSISTENT);
                    message.getMessageProperties().setMessageId(msg.getMsgId());
                    return message;
                },
                correlationData
        );
    }

    private Object deserializePayload(LocalMessage msg) throws JsonProcessingException {
        if ("ORDER_CLOSE_DELAY".equals(msg.getBizType())) {
            return objectMapper.readValue(msg.getPayloadJson(), OrderCloseEvent.class);
        }
        return objectMapper.readValue(msg.getPayloadJson(), OrderCreateEvent.class);
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize MQ event", e);
        }
    }
}
