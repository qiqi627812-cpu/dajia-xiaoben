<div align="center">
  <img src="assets/app-icon.png" width="112" alt="大家小本图标">
  <h1>大家小本</h1>
  <p>把今天吃什么、家庭花销和生活备忘，装进一个温暖的微信小程序。</p>

  [![WeChat Mini Program](https://img.shields.io/badge/WeChat-Mini%20Program-07C160?logo=wechat&logoColor=white)](https://developers.weixin.qq.com/miniprogram/dev/framework/)
  [![CloudBase](https://img.shields.io/badge/CloudBase-Optional-0052D9)](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html)
  [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
</div>

![大家小本视觉图](assets/kitchen-friends.jpg)

## 项目简介

「大家小本」是一款原生微信小程序，围绕家庭菜单、多人记账、生活备忘和家庭协作设计。默认使用本地缓存，导入即可体验；配置微信云开发后，可通过 6 位家庭码让多位家庭成员共享数据，也可加入和切换多个家庭。

项目没有使用第三方 UI 框架，页面、状态管理和数据交互均由原生 WXML、WXSS 与 JavaScript 实现，适合作为微信小程序学习案例或家庭协作产品原型。

## 核心功能

- **家庭菜单**：按热菜、凉菜、汤羹、主食、甜品、饮品、小吃和其他分类浏览；支持菜品照片裁剪、原料修改，并按早餐、午餐、晚餐、下午茶和夜宵点菜。
- **多人账本**：记录金额、币种、汇率、分类、归属成员、参与成员、日期与备注，支持个人支出、多人平摊和自定义结算币种。
- **数据概览**：按支出分类生成饼图，按家庭成员生成平摊图；首页直接展示今天各餐点菜、未完成备忘和本月花销。
- **生活备忘**：支持日期、时间、重复周期、提前提醒、添加人、过期状态和编辑操作，可写入手机系统日历；拒绝权限后也可重新前往设置。
- **家庭共享**：可选接入微信云开发，通过家庭码同步菜单、账本、成员心情和备忘；支持加入多个家庭并随时切换。
- **成员与权限**：家庭名称可自定义，成员可以修改姓名和心情；创建者可设置管理员、移除成员，成员也可主动退出。
- **上手引导**：首次进入使用页面内分步指引，首页可随时重新打开。

## 界面预览

![大家小本当前版本界面预览](docs/screenshots/feature-overview.svg)

> 预览图根据当前 WXML/WXSS 界面绘制，用于展示首页、菜单、账本和备忘的最新信息结构；实际显示会随手机尺寸和家庭数据略有不同。

## 技术设计

| 模块 | 实现 |
| --- | --- |
| 客户端 | 原生微信小程序（WXML / WXSS / JavaScript） |
| 本地状态 | 微信本地缓存 + 轻量状态封装 |
| 云端能力 | 微信云开发数据库、云存储与云函数 |
| 数据同步 | 本地优先；配置云环境后自动启用家庭共享 |
| 数据可视化 | 原生 WXSS 饼图与横向柱状图，无图表依赖 |

```text
.
├── assets/                    # 项目图片资源
├── cloudfunctions/familyData # 家庭数据云函数
├── config/cloud.js            # 云环境配置（默认关闭）
├── pages/
│   ├── home/                  # 首页与家庭共享入口
│   ├── menu/                  # 点菜与菜品管理
│   ├── ledger/                # 账本与统计
│   ├── memo/                  # 备忘与系统日历
│   ├── mood/                  # 姓名与心情设置
│   └── family/                # 多家庭、成员与管理员设置
├── utils/cloud.js             # 云端数据访问封装
└── utils/store.js             # 本地状态与持久化
```

## 快速开始

### 1. 获取代码

```bash
git clone https://github.com/qiqi627812-cpu/dajia-xiaoben.git
cd dajia-xiaoben
```

### 2. 导入项目

1. 打开微信开发者工具，选择「导入项目」。
2. 项目目录选择本仓库根目录。
3. 初次体验可使用测试号；需要真机调试或发布时，请在开发者工具中填写自己的小程序 AppID。
4. 点击「编译」，无需服务器即可体验本地模式。

### 3. 开启家庭共享（可选）

本地模式无需任何云端配置。如需跨设备同步，请按 [微信云开发配置指南](CLOUD_SETUP.md) 创建环境、数据库集合并部署云函数。

> AppID 和云环境 ID 属于客户端可见的项目标识，并不是密钥；Fork 后请替换为自己的项目配置。`project.private.config.json` 不会提交，也请勿把 AppSecret、访问令牌或其他密钥写入代码。

## 数据与隐私

- 未配置云环境时，数据仅保存在当前设备的微信小程序本地空间；清除数据后不可恢复。
- 开启云同步后，客户端不直接读写数据库，所有共享操作统一经过 `familyData` 云函数。
- 家庭码用于识别共享空间，不应视为高强度身份认证；用于真实敏感财务数据前，建议进一步增加成员授权和服务端校验。
- 示例仓库不包含用户数据、AppSecret、访问令牌或其他服务端密钥。

## 后续计划

- [ ] 增加账单导出与月度趋势
- [ ] 补充自动化测试和 CI 检查
- [ ] 完善无障碍与深色模式体验

## 最近更新

本轮升级补充了多家庭与成员管理、心情状态、按餐次点菜、菜品图片裁剪、过期备忘、系统权限恢复、多货币折算和账本饼图，并统一调整了手机端卡片、按钮和窄屏布局。完整记录见 [CHANGELOG.md](CHANGELOG.md)。

## 参与贡献

欢迎提交 Issue 或 Pull Request。提交代码前，请确保相关 JavaScript 文件能够通过语法检查，并避免提交用户数据、AppSecret、访问令牌及构建产物；AppID 或云环境 ID 的变更需要在说明中明确标注。

## 开源许可

本项目采用 [MIT License](LICENSE) 开源。
