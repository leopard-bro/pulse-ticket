package com.pulseticket.domain.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
public class BatchScheduleSlotsRequest {

    @NotNull(message = "景区 ID 不能为空")
    private Long spotId;

    @NotNull(message = "开始日期不能为空")
    private LocalDate startDate;

    @NotNull(message = "结束日期不能为空")
    private LocalDate endDate;

    @NotNull(message = "单场次放票量不能为空")
    @Min(value = 1, message = "放票量至少为 1")
    private Integer totalStock;

    @DecimalMin(value = "0.00", message = "售价不能为负")
    private BigDecimal price;

    private LocalDateTime saleStartTime;

    private Boolean autoWarmup = true;
}
