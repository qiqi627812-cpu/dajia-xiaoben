<div align="center">
  <img src="assets/app-icon.png" width="112" alt="大家小本图标">
  <h1>大家小本</h1>
  <p>把今晚吃什么、家庭花销和生活备忘，装进一个温暖的微信小程序。</p>

  [![WeChat Mini Program](https://img.shields.io/badge/WeChat-Mini%20Program-07C160?logo=wechat&logoColor=white)](https://developers.weixin.qq.com/miniprogram/dev/framework/)
  [![CloudBase](https://img.shields.io/badge/CloudBase-Optional-0052D9)](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html)
  [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
</div>

![大家小本视觉图](assets/kitchen-friends.jpg)

## 项目简介

「大家小本」是一款原生微信小程序，围绕家庭日常的三个高频场景设计：共同点菜、多人记账和生活备忘。默认使用本地缓存，导入即可体验；配置微信云开发后，可通过 6 位家庭码让多位家庭成员共享数据。

项目没有使用第三方 UI 框架，页面、状态管理和数据交互均由原生 WXML、WXSS 与 JavaScript 实现，适合作为微信小程序学习案例或家庭协作产品原型。

## 核心功能

- **家庭菜单**：按热菜、凉菜、汤羹、主食、甜品、饮品等分类浏览，支持新增、编辑、拍照和选择今晚菜单。
- **多人账本**：记录金额、分类、归属成员、参与成员、日期与备注，支持个人支出和多人平摊。
- **数据概览**：按支出分类和家庭成员生成当月横向柱状图，首页汇总今晚菜单与本月花销。
- **生活备忘**：新增、完成、恢复和删除备忘，可调用微信能力写入手机系统日历。
- **家庭共享**：可选接入微信云开发，通过家庭码在多台设备间同步菜单、账本和备忘。
- **上手引导**：首次进入展示三步引导，首页可随时重新打开。

## 技术设计

| 模块 | 实现 |
| --- | --- |
| 客户端 | 原生微信小程序（WXML / WXSS / JavaScript） |
| 本地状态 | 微信本地缓存 + 轻量状态封装 |
| 云端能力 | 微信云开发数据库、云存储与云函数 |
| 数据同步 | 本地优先；配置云环境后自动启用家庭共享 |
| 数据可视化 | 原生 WXSS 横向柱状图，无图表依赖 |

```text
.
├── assets/                    # 项目图片资源
├── cloudfunctions/familyData # 家庭数据云函数
├── config/cloud.js            # 云环境配置（默认关闭）
├── pages/
│   ├── home/                  # 首页与家庭共享入口
│   ├── menu/                  # 点菜与菜品管理
│   ├── ledger/                # 账本与统计
│   └── memo/                  # 备忘与系统日历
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

> 仓库中的 `config/cloud.js` 不包含真实云环境 ID，`project.private.config.json` 也不会提交。请勿把 AppSecret、访问令牌或其他密钥写入代码。

## 数据与隐私

- 未配置云环境时，数据仅保存在当前设备的微信小程序本地空间；清除数据后不可恢复。
- 开启云同步后，客户端不直接读写数据库，所有共享操作统一经过 `familyData` 云函数。
- 家庭码用于识别共享空间，不应视为高强度身份认证；用于真实敏感财务数据前，建议进一步增加成员授权和服务端校验。
- 示例仓库不包含作者的 AppID、云环境 ID、用户数据或密钥。

## 后续计划

- [ ] 增加账单导出与月度趋势
- [ ] 增加家庭成员邀请与权限管理
- [ ] 补充自动化测试和 CI 检查
- [ ] 完善无障碍与深色模式体验

## 参与贡献

欢迎提交 Issue 或 Pull Request。提交代码前，请确保相关 JavaScript 文件能够通过语法检查，并避免提交个人 AppID、云环境 ID、用户数据及构建产物。

## 开源许可

本项目采用 [MIT License](LICENSE) 开源。
