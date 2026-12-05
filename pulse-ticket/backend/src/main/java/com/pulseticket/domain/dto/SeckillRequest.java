package com.pulseticket.domain.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class SeckillRequest {

    @NotNull(message = "场次 ID 不能为空")
    private Long slotId;

    @NotNull(message = "实名出行人 ID 不能为空")
    private Long visitorId;
}
