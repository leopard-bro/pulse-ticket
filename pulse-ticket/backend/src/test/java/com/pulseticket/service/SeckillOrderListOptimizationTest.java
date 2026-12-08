package com.pulseticket.service;

import com.github.benmanes.caffeine.cache.Caffeine;
import com.pulseticket.common.IdCardCryptoUtil;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.vo.OrderVO;
import com.pulseticket.domain.vo.PageResultVO;
import com.pulseticket.infrastructure.cache.DistributedLockProvider;
import com.pulseticket.infrastructure.cache.LocalDistributedLockProvider;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.infrastructure.mq.ReliableMqProducer;
import com.pulseticket.mapper.ScenicSpotMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.mapper.UserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SeckillOrderListOptimizationTest {

    @Mock
    private VisitorService visitorService;
    @Mock
    private SpotService spotService;
    @Mock
    private UserMapper userMapper;
    @Mock
    private TicketSlotMapper ticketSlotMapper;
    @Mock
    private TicketOrderMapper ticketOrderMapper;
    @Mock
    private ScenicSpotMapper scenicSpotMapper;
    @Mock
    private SeckillStockGate seckillStockGate;
    @Mock
    private MultiLevelSpotCacheService spotCacheService;
    @Mock
    private SnowflakeIdGenerator snowflakeIdGenerator;
    @Mock
    private ReliableMqProducer reliableMqProducer;

    private SeckillService seckillService;

    @BeforeEach
    void setUp() {
        PulseTicketProperties props = new PulseTicketProperties();
        DistributedLockProvider lockProvider = new LocalDistributedLockProvider();
        seckillService = new SeckillService(
                visitorService,
                spotService,
                userMapper,
                new IdCardCryptoUtil(props),
                ticketSlotMapper,
                ticketOrderMapper,
                scenicSpotMapper,
                seckillStockGate,
                spotCacheService,
                lockProvider,
                snowflakeIdGenerator,
                reliableMqProducer,
                props,
                Caffeine.newBuilder().build()
        );
    }

    @Test
    void shouldBatchLoadSpotsAndSlotsOnceWithoutNPlusOneAndComputeCursor() {
        Long userId = 42L;
        TicketOrder o1 = buildOrder(300L, 9001L, userId, 1L, 10L);
        TicketOrder o2 = buildOrder(200L, 9002L, userId, 2L, 20L);
        TicketOrder o3Extra = buildOrder(100L, 9003L, userId, 1L, 10L);

        when(ticketOrderMapper.countUserOrders(userId, null)).thenReturn(3L);
        when(ticketOrderMapper.selectUserOrdersByCursor(userId, null, null, 3))
                .thenReturn(List.of(o1, o2, o3Extra));

        when(scenicSpotMapper.selectByIds(Set.of(1L, 2L))).thenReturn(List.of(
                ScenicSpot.builder().id(1L).name("故宫博物院").build(),
                ScenicSpot.builder().id(2L).name("中国国家博物馆").build()
        ));
        when(ticketSlotMapper.selectByIds(Set.of(10L, 20L))).thenReturn(List.of(
                TicketSlot.builder().id(10L).spotId(1L).playDate(LocalDate.of(2026, 12, 7)).timeSlot(1).build(),
                TicketSlot.builder().id(20L).spotId(2L).playDate(LocalDate.of(2026, 12, 8)).timeSlot(2).build()
        ));

        PageResultVO<OrderVO> page = seckillService.listMyOrders(userId, null, null, 1, 2);

        assertThat(page.getTotal()).isEqualTo(3L);
        assertThat(page.isHasMore()).isTrue();
        assertThat(page.getNextCursor()).isEqualTo("200");
        assertThat(page.getRecords()).hasSize(2);
        assertThat(page.getRecords().get(0).getSpotName()).isEqualTo("故宫博物院");
        assertThat(page.getRecords().get(1).getSpotName()).isEqualTo("中国国家博物馆");

        verify(scenicSpotMapper, times(1)).selectByIds(Set.of(1L, 2L));
        verify(scenicSpotMapper, never()).selectById(anyLong());
        verify(ticketSlotMapper, times(1)).selectByIds(Set.of(10L, 20L));
        verify(ticketSlotMapper, never()).selectById(anyLong());
        verify(ticketOrderMapper, never()).selectUserOrders(anyLong(), any(), anyInt(), anyInt());
    }

    @Test
    void shouldUseCursorQueryInsteadOfOffsetWhenCursorProvided() {
        Long userId = 42L;
        TicketOrder o3 = buildOrder(100L, 9003L, userId, 1L, 10L);

        when(ticketOrderMapper.countUserOrders(userId, 1)).thenReturn(3L);
        when(ticketOrderMapper.selectUserOrdersByCursor(userId, 1, 200L, 3))
                .thenReturn(List.of(o3));
        when(scenicSpotMapper.selectByIds(Set.of(1L))).thenReturn(List.of(
                ScenicSpot.builder().id(1L).name("故宫博物院").build()
        ));
        when(ticketSlotMapper.selectByIds(Set.of(10L))).thenReturn(List.of(
                TicketSlot.builder().id(10L).spotId(1L).playDate(LocalDate.of(2026, 12, 7)).timeSlot(1).build()
        ));

        PageResultVO<OrderVO> page = seckillService.listMyOrders(userId, 1, 200L, 2, 2);

        assertThat(page.isHasMore()).isFalse();
        assertThat(page.getNextCursor()).isNull();
        assertThat(page.getRecords()).hasSize(1);
        assertThat(page.getRecords().get(0).getOrderNo()).isEqualTo("9003");

        verify(ticketOrderMapper, times(1)).selectUserOrdersByCursor(eq(userId), eq(1), eq(200L), eq(3));
        verify(ticketOrderMapper, never()).selectUserOrders(anyLong(), any(), anyInt(), anyInt());
    }

    private TicketOrder buildOrder(Long id, Long orderNo, Long userId, Long spotId, Long slotId) {
        LocalDateTime now = LocalDateTime.now();
        return TicketOrder.builder()
                .id(id)
                .orderNo(orderNo)
                .userId(userId)
                .spotId(spotId)
                .slotId(slotId)
                .visitorId(1L)
                .visitorName("林清欢")
                .payAmount(new BigDecimal("60.00"))
                .status(1)
                .expireAt(now.plusMinutes(15))
                .createdAt(now)
                .build();
    }
}
