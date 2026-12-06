package com.pulseticket.domain.vo;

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
public class ETicketVO {
    private String ticketCode;
    private String orderNo;
    private Long spotId;
    private String spotName;
    private Long slotId;
    private String visitorName;
    private String idCardMasked;
    private LocalDate playDate;
    private Integer timeSlot;
    private String timeSlotLabel;
    private Integer ticketStatus;
    private String ticketStatusLabel;
    private LocalDateTime checkedInAt;
    private String checkedInBy;
    private LocalDateTime createdAt;
    private boolean virtualTourEnabled;
}
