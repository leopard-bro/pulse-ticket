package com.pulseticket.domain.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class SaveSpotRequest {

    @NotBlank(message = "景区编码不能为空")
    private String code;

    @NotBlank(message = "景区名称不能为空")
    private String name;

    @NotBlank(message = "所属城市不能为空")
    private String city;

    private String address = "";
    private String coverUrl = "";
    private String summary = "";
    private String openHours = "08:30-17:00";
    private String closedDays = "";

    @NotNull(message = "基础票价不能为空")
    @DecimalMin(value = "0.00", message = "票价不能为负")
    private BigDecimal basePrice;

    @Min(value = 0, message = "退票截止小时数不能为负")
    private Integer refundDeadlineHours = 2;

    private Integer status = 1;
}
