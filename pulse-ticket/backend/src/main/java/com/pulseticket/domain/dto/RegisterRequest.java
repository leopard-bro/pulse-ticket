package com.pulseticket.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class RegisterRequest {

    @NotBlank(message = "用户名不能为空")
    @Size(min = 3, max = 32, message = "用户名长度需在 3-32 位之间")
    @Pattern(regexp = "^[a-zA-Z0-9_]+$", message = "用户名仅支持字母、数字和下划线")
    private String username;

    @NotBlank(message = "密码不能为空")
    @Size(min = 6, max = 64, message = "密码长度需在 6-64 位之间")
    private String password;

    @Size(max = 32, message = "昵称不能超过 32 字")
    private String nickname;

    @Pattern(regexp = "^$|^1[3-9]\\d{9}$", message = "手机号格式不正确")
    private String phone;

    /**
     * 可选：注册时同步绑定本人实名出行人
     */
    @Size(max = 32, message = "姓名不能超过 32 字")
    private String realName;

    @Pattern(regexp = "^$|^[0-9]{17}[0-9Xx]$", message = "身份证号需为 18 位有效格式")
    private String idCard;
}
