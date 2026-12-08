package com.pulseticket.domain.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class UpdateSpotPassPoolRequest {

    @NotNull(message = "总放票量不能为空")
    @Min(value = 1, message = "总放票量至少为 1")
    @Max(value = 1000000, message = "总放票量不能超过 1000000")
    private Integer totalStock;

    @NotNull(message = "票价不能为空")
    @DecimalMin(value = "0.00", message = "票价不能为负数")
    private BigDecimal price;

    private LocalDateTime saleStartTime;

    /**
     * 1 = on sale, 0 = paused/not on sale
     */
    private Integer saleStatus = 1;
}
