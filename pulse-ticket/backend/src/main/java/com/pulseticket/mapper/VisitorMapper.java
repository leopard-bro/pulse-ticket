package com.pulseticket.mapper;

import com.pulseticket.domain.entity.Visitor;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface VisitorMapper {

    List<Visitor> selectByUserId(@Param("userId") Long userId);

    Visitor selectByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    Visitor selectByUserIdAndIdCardHash(@Param("userId") Long userId, @Param("idCardHash") String idCardHash);

    int insert(Visitor visitor);

    int updateVisitor(Visitor visitor);

    int clearDefaultByUserId(@Param("userId") Long userId);

    int markDefault(@Param("id") Long id, @Param("userId") Long userId);

    int deleteByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);
}
