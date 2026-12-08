package com.pulseticket.mapper;

import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.vo.StatusCountRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface LocalMessageMapper {

    int insert(LocalMessage message);

    LocalMessage selectById(@Param("msgId") String msgId);

    int markConfirmed(@Param("msgId") String msgId);

    int markRetryScheduled(@Param("msgId") String msgId,
                           @Param("retryCount") int retryCount,
                           @Param("nextRetryTime") LocalDateTime nextRetryTime,
                           @Param("errorReason") String errorReason);

    int markFailed(@Param("msgId") String msgId,
                   @Param("retryCount") int retryCount,
                   @Param("errorReason") String errorReason);

    List<LocalMessage> selectPendingForRetry(@Param("now") LocalDateTime now, @Param("limit") int limit);

    List<LocalMessage> selectRecent(@Param("status") Integer status, @Param("limit") int limit);

    int resetForManualRetry(@Param("msgId") String msgId, @Param("now") LocalDateTime now);

    long countByStatus(@Param("status") int status);

    List<StatusCountRow> countGroupedByStatus();
}
