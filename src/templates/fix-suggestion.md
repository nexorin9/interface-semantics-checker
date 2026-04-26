# 修复建议报告模板

## 使用说明

本模板用于生成接口语义差异的修复建议报告。

### 生成方式

```bash
# 生成 Markdown 格式报告
interface-semantics-checker --input ./interfaces --output ./report --format markdown --export-fixes

# 生成 JSON 格式报告
interface-semantics-checker --input ./interfaces --output ./report --format json --export-fixes

# 生成 SQL 迁移脚本
interface-semantics-checker --input ./interfaces --output ./migrations.sql --format sql --export-fixes
```

### 报告结构

- **摘要信息**: 生成时间、差异数量、预计工作量
- **按严重程度分组**: ERROR > WARNING > SUGGESTION
- **每个差异包含**:
  - 差异类型和严重程度
  - 涉及字段详情
  - 修复建议（字段映射、类型转换、枚举映射）
  - SQL 迁移参考（可选）

### 字段映射说明

对于 NAME_MISMATCH 类型差异，系统会建议：
- 源字段到目标字段的映射方向
- 映射置信度
- 推荐的命名规范

### 类型转换说明

对于 TYPE_MISMATCH 类型差异，系统会生成：
- TypeScript/JavaScript 转换函数代码
- 处理边界情况（如 NaN、null）

### 枚举映射说明

对于 ENUM_MISMATCH 类型差异，系统会生成：
- 枚举值对照表
- 未映射的值列表
- 运行时映射函数

### SQL 迁移

生成的 SQL 脚本支持：
- MySQL 语法
- PostgreSQL 语法
- 注释掉的示例，可根据实际数据库选择

## 注意事项

1. 生成的代码片段仅供参考，请根据实际情况调整
2. SQL 迁移脚本需要根据实际表名和数据库类型修改
3. 枚举值映射需要业务人员确认
4. 建议在测试环境验证后再应用到生产环境