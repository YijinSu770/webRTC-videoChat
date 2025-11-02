# -*- coding: utf-8 -*-
from flask import Flask, send_from_directory, abort, request
from werkzeug.utils import secure_filename, safe_join
import os

app = Flask(__name__)
DIRECTORY = './'

@app.route('/')
def list_files():
    # 获取当前目录，若无指定则设置为根目录
    current_dir = request.args.get('dir', '')
    full_path = safe_join(DIRECTORY, current_dir)

    if os.path.exists(full_path) and os.path.isdir(full_path):
        # 列出目录和文件
        dirs = []
        files = []
        for item in os.listdir(full_path):
            item_full_path = os.path.join(full_path, item)
            if os.path.isdir(item_full_path):
                dirs.append(item)
            else:
                files.append(item)

        # 生成 HTML 列表
        html_output = '<h2>目录: {}</h2>'.format(current_dir)
        html_output += '<ul>'
        html_output += '<li><a href="?dir=">返回根目录</a></li>'
        if current_dir:
            parent_dir = os.path.dirname(current_dir.rstrip('/'))
            html_output += '<li><a href="?dir={}">上一层目录</a></li>'.format(parent_dir)
        for dir in sorted(dirs):
            dir_path = os.path.join(current_dir, dir)
            html_output += '<li><a href="?dir={}">{}</a> (目录)</li>'.format(dir_path, dir)
        for file in sorted(files):
            file_path = os.path.join(current_dir, file)
            html_output += '<li><a href="/files?path={}">{}</a> (文件)</li>'.format(file_path, file)
        html_output += '</ul>'
        return html_output
    else:
        abort(404)

@app.route('/files')
def file():
    # 获取文件的相对路径
    relative_path = request.args.get('path', '')
    # 安全地连接目录和文件名
    file_path = safe_join(DIRECTORY, relative_path)
    if os.path.exists(file_path) and not os.path.isdir(file_path):
        return send_from_directory(DIRECTORY, relative_path, as_attachment=True)
    else:
        abort(404)

if __name__ == '__main__':
    app.run(debug=True)