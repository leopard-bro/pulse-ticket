package com.pulseticket.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.IdCardCryptoUtil;
import com.pulseticket.domain.dto.CreateVisitorRequest;
import com.pulseticket.domain.dto.UpdateVisitorRequest;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.vo.VisitorVO;
import com.pulseticket.mapper.VisitorMapper;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class VisitorService {

    private final VisitorMapper visitorMapper;
    private final IdCardCryptoUtil idCardCryptoUtil;
    private final Cache<String, Visitor> visitorL1Cache;

    public VisitorService(VisitorMapper visitorMapper,
                          IdCardCryptoUtil idCardCryptoUtil,
                          @Qualifier("visitorL1Cache") Cache<String, Visitor> visitorL1Cache) {
        this.visitorMapper = visitorMapper;
        this.idCardCryptoUtil = idCardCryptoUtil;
        this.visitorL1Cache = visitorL1Cache;
    }

    public List<VisitorVO> listVisitors(Long userId) {
        return visitorMapper.selectByUserId(userId).stream()
                .map(this::toVO)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public VisitorVO createVisitor(Long userId, CreateVisitorRequest req) {
        String idCardHash = idCardCryptoUtil.hashIdCard(req.getIdCard());
        if (visitorMapper.selectByUserIdAndIdCardHash(userId, idCardHash) != null) {
            throw new BizException(ErrorCode.VISITOR_ALREADY_EXISTS);
        }

        List<Visitor> existing = visitorMapper.selectByUserId(userId);
        boolean shouldBeDefault = Boolean.TRUE.equals(req.getIsDefault()) || existing.isEmpty();
        if (shouldBeDefault && !existing.isEmpty()) {
            visitorMapper.clearDefaultByUserId(userId);
        }

        Visitor visitor = Visitor.builder()
                .userId(userId)
                .realName(req.getRealName().trim())
                .idCardMasked(idCardCryptoUtil.maskIdCard(req.getIdCard()))
                .idCardHash(idCardHash)
                .phoneMasked(idCardCryptoUtil.maskPhone(req.getPhone()))
                .isDefault(shouldBeDefault ? 1 : 0)
                .build();
        visitorMapper.insert(visitor);
        return toVO(visitor);
    }

    @Transactional(rollbackFor = Exception.class)
    public VisitorVO updateVisitor(Long userId, Long visitorId, UpdateVisitorRequest req) {
        Visitor existing = visitorMapper.selectByIdAndUserId(visitorId, userId);
        if (existing == null) {
            throw new BizException(ErrorCode.VISITOR_NOT_FOUND);
        }

        String nextIdCardMasked = existing.getIdCardMasked();
        String nextIdCardHash = existing.getIdCardHash();
        if (req.getIdCard() != null && !req.getIdCard().isBlank()) {
            String newHash = idCardCryptoUtil.hashIdCard(req.getIdCard());
            Visitor conflict = visitorMapper.selectByUserIdAndIdCardHash(userId, newHash);
            if (conflict != null && !conflict.getId().equals(visitorId)) {
                throw new BizException(ErrorCode.VISITOR_ALREADY_EXISTS);
            }
            nextIdCardHash = newHash;
            nextIdCardMasked = idCardCryptoUtil.maskIdCard(req.getIdCard());
        }

        String nextPhoneMasked = existing.getPhoneMasked();
        if (req.getPhone() != null && !req.getPhone().isBlank()) {
            nextPhoneMasked = idCardCryptoUtil.maskPhone(req.getPhone());
        }

        int nextIsDefault = existing.getIsDefault() != null ? existing.getIsDefault() : 0;
        if (Boolean.TRUE.equals(req.getIsDefault())) {
            visitorMapper.clearDefaultByUserId(userId);
            nextIsDefault = 1;
        } else if (Boolean.FALSE.equals(req.getIsDefault())) {
            nextIsDefault = 0;
        }

        existing.setRealName(req.getRealName().trim());
        existing.setIdCardMasked(nextIdCardMasked);
        existing.setIdCardHash(nextIdCardHash);
        existing.setPhoneMasked(nextPhoneMasked);
        existing.setIsDefault(nextIsDefault);
        visitorMapper.updateVisitor(existing);
        visitorL1Cache.invalidate(cacheKey(userId, visitorId));
        return toVO(existing);
    }

    @Transactional(rollbackFor = Exception.class)
    public void setDefaultVisitor(Long userId, Long visitorId) {
        Visitor target = visitorMapper.selectByIdAndUserId(visitorId, userId);
        if (target == null) {
            throw new BizException(ErrorCode.VISITOR_NOT_FOUND);
        }
        visitorMapper.clearDefaultByUserId(userId);
        visitorMapper.markDefault(visitorId, userId);
    }

    @Transactional(rollbackFor = Exception.class)
    public void deleteVisitor(Long userId, Long visitorId) {
        int deleted = visitorMapper.deleteByIdAndUserId(visitorId, userId);
        if (deleted == 0) {
            throw new BizException(ErrorCode.VISITOR_NOT_FOUND);
        }
        visitorL1Cache.invalidate(cacheKey(userId, visitorId));
    }

    public Visitor requireVisitor(Long userId, Long visitorId) {
        String key = cacheKey(userId, visitorId);
        Visitor cached = visitorL1Cache.getIfPresent(key);
        if (cached != null) {
            return cached;
        }
        Visitor visitor = visitorMapper.selectByIdAndUserId(visitorId, userId);
        if (visitor == null) {
            throw new BizException(ErrorCode.VISITOR_NOT_FOUND);
        }
        visitorL1Cache.put(key, visitor);
        return visitor;
    }

    private String cacheKey(Long userId, Long visitorId) {
        return userId + ":" + visitorId;
    }

    private VisitorVO toVO(Visitor v) {
        return VisitorVO.builder()
                .id(v.getId())
                .realName(v.getRealName())
                .idCardMasked(v.getIdCardMasked())
                .phoneMasked(v.getPhoneMasked())
                .isDefault(Integer.valueOf(1).equals(v.getIsDefault()))
                .createdAt(v.getCreatedAt())
                .build();
    }
}
