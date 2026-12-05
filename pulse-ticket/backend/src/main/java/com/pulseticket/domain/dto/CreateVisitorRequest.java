package com.pulseticket.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateVisitorRequest {

    @NotBlank(message = "实名姓名不能为空")
    @Size(min = 2, max = 32, message = "姓名长度需在 2-32 位之间")
    private String realName;

    @NotBlank(message = "身份证号不能为空")
    @Pattern(regexp = "^[0-9]{17}[0-9Xx]$", message = "身份证号需为 18 位有效格式")
    private String idCard;

    @Pattern(regexp = "^$|^1[3-9]\\d{9}$", message = "手机号格式不正确")
    private String phone;

    private Boolean isDefault = false;
}
