package com.pulseticket.mapper;

import com.pulseticket.domain.entity.User;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

@Mapper
public interface UserMapper {

    User selectById(@Param("id") Long id);

    List<User> selectByIds(@Param("ids") Collection<Long> ids);

    User selectByUsername(@Param("username") String username);

    int insert(User user);
}
