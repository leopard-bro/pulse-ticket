package com.pulseticket.infrastructure.mq;

import com.pulseticket.config.RabbitMqConfig;
import com.rabbitmq.client.Channel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderCloseConsumer {

    private final OrderCloseProcessor orderCloseProcessor;

    @RabbitListener(queues = RabbitMqConfig.ORDER_CLOSE_QUEUE)
    public void onMessage(OrderCloseEvent event,
                          Channel channel,
                          @Header(AmqpHeaders.DELIVERY_TAG) long deliveryTag) throws IOException {
        try {
            orderCloseProcessor.closeIfUnpaid(event);
            channel.basicAck(deliveryTag, false);
        } catch (Exception ex) {
            log.error("Failed to process OrderCloseEvent orderNo={}", event.getOrderNo(), ex);
            channel.basicNack(deliveryTag, false, false);
        }
    }
}
