package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VisitorVO {
    private Long id;
    private String realName;
    private String idCardMasked;
    private String phoneMasked;
    private boolean isDefault;
    private LocalDateTime createdAt;
}
