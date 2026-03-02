/**
 * 飞书定时消息 Tampermonkey 脚本 - 主入口
 * @version 1.0.0
 */

(function() {
    'use strict';

    console.log('[飞书定时消息] 脚本加载中...');

    // ==================== 配置 ====================
    const CONFIG = {
        selectors: {
            toolbar: '.lark__editor--toolbar',
            inputArea: '[contenteditable="true"]',
            sendButton: 'button',
        },
        buttonId: 'feishu-schedule-btn'
    };

    // ==================== 工具函数 ====================
    const utils = {
        /**
         * 等待元素出现
         */
        waitForElement(selector, callback, maxAttempts = 50) {
            let attempts = 0;
            const interval = setInterval(() => {
                const element = document.querySelector(selector);
                if (element) {
                    clearInterval(interval);
                    callback(element);
                } else if (++attempts >= maxAttempts) {
                    clearInterval(interval);
                    console.warn('[飞书定时消息] 等待元素超时:', selector);
                }
            }, 200);
        },

        /**
         * 获取输入框实际内容（排除占位符）
         */
        getActualInputText(inputArea) {
            const children = inputArea.children;
            for (let child of children) {
                const text = child.textContent;
                const cleanText = text.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
                if (cleanText && !cleanText.startsWith('发送给')) {
                    return true;
                }
            }
            return false;
        },

        /**
         * 查找发送按钮
         */
        findSendButton() {
            const buttons = document.querySelectorAll('button');
            for (let btn of buttons) {
                if (btn.querySelector('[data-icon="SendColorful"]')) {
                    return btn;
                }
            }
            return null;
        },

        /**
         * 查找 toolbar 容器
         */
        findToolbar(startElement) {
            let element = startElement;
            while (element && !element.className.includes('lark__editor--toolbar')) {
                element = element.parentElement;
            }
            return element;
        },

    };

    // ==================== 飞书原生 API ====================
    const feishuAPI = {
        /**
         * 获取 webpack_require 函数
         */
        getWebpackRequire() {
            if (this._webpackRequire) {
                return this._webpackRequire;
            }

            try {
                const chunks = window.webpackChunkLarkletMessenger;
                if (!chunks) {
                    console.error('[飞书定时消息] 未找到 webpack chunks');
                    return null;
                }

                chunks.push([['__get_require__'], {}, (req) => {
                    this._webpackRequire = req;
                }]);

                console.log('[飞书定时消息] 已获取 webpack_require');
                return this._webpackRequire;
            } catch (error) {
                console.error('[飞书定时消息] 获取 webpack_require 失败', error);
                return null;
            }
        },

        /**
         * 获取 Modal 服务
         */
        getModalService() {
            if (this._modalService) {
                return this._modalService;
            }

            const require = this.getWebpackRequire();
            if (!require) {
                return null;
            }

            try {
                // 尝试模块 14257
                const mod = require('14257');
                if (mod && mod.L) {
                    this._modalService = mod.L;
                    console.log('[飞书定时消息] 已获取 Modal 服务 (模块 14257)');
                    return this._modalService;
                }
            } catch (error) {
                console.error('[飞书定时消息] 无法加载 Modal 服务', error);
            }

            return null;
        },

        /**
         * 通过 React Fiber 查找编辑器实例
         */
        findEditorInstance() {
            const inputArea = document.querySelector(CONFIG.selectors.inputArea);
            if (!inputArea) {
                console.error('[飞书定时消息] 未找到输入框');
                return null;
            }

            // 遍历 React Fiber 树 - 支持不同版本的 React key
            const fiberKey = Object.keys(inputArea).find(key =>
                key.startsWith('__reactInternalInstance') || key.startsWith('__reactFiber')
            );

            if (!fiberKey) {
                console.error('[飞书定时消息] 未找到 React Fiber key');
                console.log('[飞书定时消息] 可用的 keys:', Object.keys(inputArea));
                return null;
            }

            console.log('[飞书定时消息] 使用 React Fiber key:', fiberKey);
            let fiber = inputArea[fiberKey];
            let depth = 0;
            const maxDepth = 50;

            // 向上查找编辑器组件
            while (fiber && depth < maxDepth) {
                if (fiber.stateNode && typeof fiber.stateNode.handleSubmit === 'function') {
                    console.log('[飞书定时消息] 找到编辑器实例 (深度:', depth, ')');
                    return fiber.stateNode;
                }
                fiber = fiber.return;
                depth++;
            }

            console.error('[飞书定时消息] 未找到编辑器实例 (搜索深度:', depth, ')');
            return null;
        },

        /**
         * 打开飞书原生定时消息弹窗并发送
         */
        async openScheduleModal() {
            const modalService = this.getModalService();
            if (!modalService) {
                alert('错误：无法找到飞书 Modal 服务\n\n可能原因：\n1. 飞书版本不支持\n2. 模块 ID 已变更');
                return false;
            }

            if (typeof modalService.openCreateScheduleMessageModal !== 'function') {
                console.error('[飞书定时消息] Modal 服务中没有 openCreateScheduleMessageModal 方法');
                console.log('[飞书定时消息] 可用的方法:', Object.keys(modalService));
                alert('错误：飞书 API 不兼容\n\n请检查飞书版本或联系开发者');
                return false;
            }

            try {
                console.log('[飞书定时消息] 正在打开原生弹窗...');

                // 打开弹窗，等待用户选择时间
                const result = await modalService.openCreateScheduleMessageModal({
                    type: 'CREATE',
                    is12Hour: false,
                    timezone: undefined
                });

                console.log('[飞书定时消息] 弹窗返回结果:', result);

                // 检查返回值
                if (!result) {
                    console.log('[飞书定时消息] 用户取消了操作');
                    return false;
                }

                // 如果弹窗返回了时间，需要手动发送
                // 根据文档，弹窗可能只是选择器，不会自动发送
                // 我们需要获取编辑器实例并调用 handleSubmit

                // 查找编辑器
                const editor = this.findEditorInstance();
                if (!editor) {
                    alert('错误：无法找到编辑器实例\n\n可能原因：\n1. 不在聊天会话中\n2. 输入框未加载');
                    return false;
                }

                // 如果 result 包含时间，使用它；否则使用当前时间+1小时
                let scheduleTime;
                if (result.scheduleTime) {
                    scheduleTime = result.scheduleTime;
                } else if (result.timestamp) {
                    scheduleTime = String(Math.floor(result.timestamp / 1000));
                } else {
                    // 默认1小时后
                    scheduleTime = String(Math.floor(Date.now() / 1000) + 3600);
                }

                console.log('[飞书定时消息] 准备发送定时消息，时间戳:', scheduleTime);

                // 调用编辑器的 handleSubmit 方法
                editor.handleSubmit({
                    scheduleTime: scheduleTime
                });

                console.log('[飞书定时消息] 定时消息已发送');

                return true;

            } catch (error) {
                console.error('[飞书定时消息] 操作失败', error);

                // 用户取消不算错误
                if (error.message && (error.message.includes('cancel') || error.message.includes('取消'))) {
                    console.log('[飞书定时消息] 用户取消了操作');
                    return false;
                }

                alert('操作失败：' + error.message);
                return false;
            }
        }
    };


    const button = {
        element: null,

        /**
         * 创建定时消息按钮
         */
        create() {
            const sendButton = utils.findSendButton();
            if (!sendButton) {
                console.error('[飞书定时消息] 未找到发送按钮');
                return;
            }

            const inputArea = document.querySelector(CONFIG.selectors.inputArea);
            if (!inputArea) {
                console.error('[飞书定时消息] 未找到输入框');
                return;
            }

            // 检查按钮是否已存在
            if (document.getElementById(CONFIG.buttonId)) {
                console.log('[飞书定时消息] 按钮已存在');
                return;
            }

            const toolbar = utils.findToolbar(sendButton);
            if (!toolbar) {
                console.error('[飞书定时消息] 未找到 toolbar');
                return;
            }

            // 创建按钮
            const btn = this.createButtonElement();
            this.element = btn;

            // 添加到 toolbar
            const wrapper = document.createElement('div');
            wrapper.className = 'toolbar-item';
            wrapper.appendChild(btn);
            toolbar.appendChild(wrapper);

            // 监听输入框变化
            this.observeInput(inputArea);

            console.log('[飞书定时消息] 按钮已添加');
        },

        /**
         * 创建按钮元素
         */
        createButtonElement() {
            const btn = document.createElement('button');
            btn.id = CONFIG.buttonId;
            btn.className = 'ud__button ud__button--icon ud__button--icon-default ud__button--icon-size-md';
            btn.title = '定时发送';
            btn.innerHTML = `
                <span class="universe-icon" style="color: #8F959E;">
                    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12 8V12L15 15M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </span>
            `;

            btn.addEventListener('click', async () => {
                if (!btn.disabled) {
                    console.log('[飞书定时消息] 按钮被点击');
                    await feishuAPI.openScheduleModal();
                }
            });

            return btn;
        },

        /**
         * 监听输入框变化
         */
        observeInput(inputArea) {
            const updateState = () => {
                const hasContent = utils.getActualInputText(inputArea);
                const icon = this.element.querySelector('.universe-icon');

                if (hasContent) {
                    icon.style.color = '#1664FF';
                    this.element.disabled = false;
                    this.element.style.cursor = 'pointer';
                } else {
                    icon.style.color = '#8F959E';
                    this.element.disabled = true;
                    this.element.style.cursor = 'not-allowed';
                }
            };

            // 初始状态
            updateState();

            // 监听变化
            const observer = new MutationObserver(updateState);
            observer.observe(inputArea, {
                characterData: true,
                childList: true,
                subtree: true
            });

            inputArea.addEventListener('input', updateState);
        }
    };

    // ==================== 初始化 ====================
    function init() {
        console.log('[飞书定时消息] 开始初始化...');

        utils.waitForElement(CONFIG.selectors.toolbar, () => {
            button.create();
        });

        // 监听 SPA 路由变化
        const pageObserver = new MutationObserver(() => {
            if (document.querySelector(CONFIG.selectors.toolbar) &&
                !document.getElementById(CONFIG.buttonId)) {
                button.create();
            }
        });

        pageObserver.observe(document.body, {
            childList: true,
            subtree: true
        });

        console.log('[飞书定时消息] 初始化完成');
    }

    // 启动
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
