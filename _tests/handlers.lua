-- No player or downloader is launched. Record the arguments passed by the hook.
local platform, action, link, expected, referrer, output = unpack(arg)
local props = {platform = platform, ['stream-open-filename'] = link}
local hook, argv, quit
mp = {
    add_hook = function(event, priority, fn)
        assert(event == 'on_load' and priority < 9) -- before http-ytproxy
        hook = fn
    end,
    get_property = function(key, default) return props[key] or default end,
    get_property_native = function(key, default) return props[key] or default end,
    set_property_native = function(key, value) props[key] = value end,
    get_property_number = function(_, default) return default end,
    set_property = function(key, value) props[key] = value end,
    command_native = function(cmd)
        assert(cmd[1] == 'expand-path')
        return '/config'
    end,
    commandv = function(cmd, ...)
        if cmd == 'quit' then
            assert(argv)
            quit = true
        else
            assert(cmd == 'run' and not argv)
            argv = {...}
        end
    end,
}
package.loaded['mp.utils'] = {file_info = function() return nil end}
package.loaded['mp.msg'] = {info = function() end, error = error}
package.loaded['mp.options'] = {read_options = function(opts, name)
    for line in io.lines('mpv/script-opts/' .. name .. '.conf') do
        local key, value = line:match('^([%w_]+)=(.*)$')
        if key then opts[key] = value end
    end
end}
dofile('mpv/scripts/protocol_hook.lua')
hook()
if action == 'ytdl' or action == 'ytdla' then
    assert(quit and argv[1] == 'yt-dlp')
    assert(argv[#argv - 1] == '--' and argv[#argv] == expected)
    assert((argv[#argv - 2] == '--extract-audio') == (action == 'ytdla'))
    local function after(flag)
        for i, value in ipairs(argv) do if value == flag then return argv[i + 1] end end
    end
    assert(after('--add-headers') == 'Referer:' .. referrer)
    assert(after('-o') == output)
else
    assert(not argv and not quit)
    assert(props['stream-open-filename'] == expected)
    assert(props['file-local-options/referrer'] == referrer)
end
