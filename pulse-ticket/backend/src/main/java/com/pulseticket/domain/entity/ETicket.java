package com.pulseticket.domain.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ETicket {
    private Long id;
    private String ticketCode;
    private Long orderNo;
    private Long userId;
    private Long spotId;
    private Long slotId;
    private String visitorName;
    private String idCardMasked;
    private LocalDate playDate;
    private Integer timeSlot;
    private Integer ticketStatus;
    private LocalDateTime checkedInAt;
    private String checkedInBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
