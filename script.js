// --- CONFIGURAÇÃO DO SUPABASE ---
const SUPABASE_URL = "https://jfwnulflhyiymnhhfydc.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impmd251bGZsaHlpeW1uaGhmeWRjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5MTA0ODYsImV4cCI6MjA5NjQ4NjQ4Nn0.8vmslxRtKxDsdz57gXGHb2Ok5h3GTltkOuIPb3ULmcc";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// =========================================================================
// 🛠️ BANCO DE DADOS DE CONFIGURAÇÃO (FÁCIL MANUTENÇÃO / MENSALIDADE)
// =========================================================================
const CONFIG_BARBEARIA = {
    // Adicione, remova ou mude valores aqui. O site se atualiza sozinho!
    servicos: [
        { id: "cabelo", nome: "Cabelo Masculino", preco: 50 },
        { id: "barba", nome: "Barba Premium", preco: 40 },
        { id: "sobrancelha", nome: "Sobrancelha na Navalha", preco: 20 },
        { id: "combo", nome: "Combo: Cabelo + Barba (Promo)", preco: 80 }
    ],
    // Horários permitidos para cada dia da semana (0 = Domingo, 1 = Segunda, etc.)
    horariosPorDia: {
        0: [], // Domingo fechado
        1: ["13:00", "14:00", "15:00", "16:00", "17:00", "18:00"], // Segunda abre mais tarde
        2: ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00", "18:00"], // Terça
        3: ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00", "18:00"], // Quarta
        4: ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00", "18:00"], // Quinta
        5: ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00"], // Sexta
        6: ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"] // Sábado
    }
};

// --- FUNÇÕES DA PÁGINA DO CLIENTE (INDEX) ---

function configurarTelaCliente() {
    if (!document.getElementById('agendamentoForm')) return;

    renderizarServicos();
    
    const dataInput = document.getElementById('data');
    dataInput.min = new Date().toISOString().split('T')[0];
    
    // Escuta quando o cliente muda a data para recalcular os horários disponíveis
    dataInput.addEventListener('change', renderizarHorariosDisponiveis);
    document.getElementById('agendamentoForm').addEventListener('submit', salvarAgendamento);
}

function renderizarServicos() {
    const container = document.getElementById('servicosContainer');
    if (!container) return;

    container.innerHTML = '';
    CONFIG_BARBEARIA.servicos.forEach(servico => {
        const label = document.createElement('label');
        label.className = "flex items-center justify-between p-3 bg-stone-950 border border-stone-800 rounded-lg cursor-pointer hover:border-amber-500/50 transition-colors";
        label.innerHTML = `
            <div class="flex items-center space-x-3">
                <input type="checkbox" name="servicosSelecionados" value="${servico.nome}" data-preco="${servico.preco}" class="accent-amber-500 w-4 h-4">
                <span class="text-sm text-stone-200">${servico.nome}</span>
            </div>
            <span class="text-xs text-amber-500 font-medium">R$ ${servico.preco}</span>
        `;
        // Adiciona evento para atualizar o preço total quando marcar/desmarcar
        label.querySelector('input').addEventListener('change', atualizarPrecoTotal);
        container.appendChild(label);
    });
}

function atualizarPrecoTotal() {
    const checkboxes = document.querySelectorAll('input[name="servicosSelecionados"]:checked');
    let total = 0;
    checkboxes.forEach(cb => {
        total += parseFloat(cb.getAttribute('data-preco'));
    });
    document.getElementById('precoTotal').innerText = `Total: R$ ${total}`;
}

async function renderizarHorariosDisponiveis() {
    const container = document.getElementById('horariosContainer');
    const dataSelecionada = document.getElementById('data').value;
    if (!container || !dataSelecionada) return;

    container.innerHTML = '<p class="text-xs text-stone-500 col-span-3 text-center">Buscando horários...</p>';

    // 1. Descobrir o dia da semana (0 = Domingo, 1 = Segunda...) sem problemas de fuso horário
    const partesData = dataSelecionada.split('-'); 
    const dataObjeto = new Date(partesData[0], partesData[1] - 1, partesData[2]);
    const diaSemana = dataObjeto.getDay();

    // BUSCA OS HORÁRIOS PERMITIDOS DA CONFIGURAÇÃO
    const horariosPermitidosDoDia = CONFIG_BARBEARIA.horariosPorDia[diaSemana];

    // CORREÇÃO: Movido para baixo da declaração da variável
    if (!horariosPermitidosDoDia || horariosPermitidosDoDia.length === 0) {
        container.innerHTML = '<p class="text-xs text-red-400 col-span-3 text-center py-2">Estabelecimento fechado neste dia.</p>';
        return;
    }

    // 2. Buscar no Supabase os horários que JÁ FORAM agendados nesta data
    const { data: agendados, error } = await supabaseClient
        .from('agendamentos')
        .select('horario')
        .eq('data', dataSelecionada);

    if (error) {
        alert("Erro na busca do Supabase: " + error.message);
        container.innerHTML = '<p class="text-xs text-red-500 col-span-3 text-center">Erro ao carregar horários.</p>';
        return;
    }

    // Cria uma lista limpa contendo apenas as strings dos horários ocupados
    const listaHorariosOcupados = agendados.map(a => a.horario);

    // 3. Renderizar na tela apenas os horários que não estão ocupados
    container.innerHTML = '';
    let mudouAlgum = false;

    // CORREÇÃO: Variável ajustada sem espaços e sem acentos
    horariosPermitidosDoDia.forEach(hora => {
        if (listaHorariosOcupados.includes(hora)) {
            return; // Pula este horário porque ele já está ocupado!
        }

        mudouAlgum = true;
        const label = document.createElement('label');
        label.className = "cursor-pointer text-center";
        label.innerHTML = `
            <input type="radio" name="horario" value="${hora}" required class="peer hidden">
            <div class="p-2 text-xs font-medium bg-stone-950 border border-stone-800 rounded-md text-stone-400 peer-checked:bg-amber-500 peer-checked:text-stone-950 peer-checked:border-amber-500 transition-all">
                ${hora}
            </div>
        `;
        container.appendChild(label);
    });

    if (!mudouAlgum) {
        container.innerHTML = '<p class="text-xs text-amber-500 col-span-3 text-center py-2">Agenda lotada para este dia!</p>';
    }
}

async function salvarAgendamento(e) {
    e.preventDefault();
    
    const nome = document.getElementById('nome').value;
    const data = document.getElementById('data').value;
    const horario = document.querySelector('input[name="horario"]:checked').value;

    // Pega todos os serviços marcados e junta em uma única string separados por vírgula
    const checkboxes = document.querySelectorAll('input[name="servicosSelecionados"]:checked');
    if (checkboxes.length === 0) {
        alert("Por favor, selecione pelo menos um serviço!");
        return;
    }
    
    const servicosArray = [];
    checkboxes.forEach(cb => servicosArray.push(cb.value));
    const servicosFinais = servicosArray.join(', ');

    // Envia para o Supabase
    const { data: insertData, error } = await supabaseClient
        .from('agendamentos')
        .insert([{ nome, servico: servicosFinais, data, horario }]);

    if (error) {
        alert("Erro ao agendar: " + error.message);
    } else {
        alert(`Sucesso, ${nome}! Agendamento de [${servicosFinais}] realizado para às ${horario}.`);
        document.getElementById('agendamentoForm').reset();
        document.getElementById('precoTotal').innerText = `Total: R$ 0`;
        renderizarHorariosDisponiveis(); // Atualiza os horários para sumir com o que foi escolhido
    }
}

// --- FUNÇÕES DO PAINEL DO BARBEIRO (DASHBOARD) ---

async function logarBarbeiro(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const senha = document.getElementById('loginSenha').value;

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: senha });

    if (error) {
        alert("Acesso negado: " + error.message);
    } else {
        verificarSessao();
    }
}

// --- ATUALIZAÇÃO DAS FUNÇÕES DO PAINEL DO BARBEIRO (DASHBOARD) ---

// --- FUNÇÕES DO PAINEL DO BARBEIRO (DASHBOARD) ---

async function verificarSessao() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    
    const loginSection = document.getElementById('loginSection');
    const dashboardSection = document.getElementById('dashboardSection');

    if (session) {
        if(loginSection) loginSection.classList.add('hidden');
        if(dashboardSection) dashboardSection.classList.remove('hidden');
        
        const filtroMesInput = document.getElementById('filtroMes');
        if (filtroMesInput && !filtroMesInput.value) {
            const hoje = new Date();
            const ano = hoje.getFullYear();
            const mes = String(hoje.getMonth() + 1).padStart(2, '0');
            filtroMesInput.value = `${ano}-${mes}`;
            
            // Escuta a mudança do filtro para recarregar a lista na hora
            filtroMesInput.addEventListener('change', carregarAgendamentos);
        }

        carregarAgendamentos();
    } else {
        if(loginSection) loginSection.classList.remove('hidden');
        if(dashboardSection) dashboardSection.classList.add('hidden');
    }
}

// Variável global para podermos destruir e recriar o gráfico sem dar bug de sobreposição
let meuGrafico = null;

async function carregarAgendamentos() {
    const filtroMesInput = document.getElementById('filtroMes');
    if (!filtroMesInput) return;

    const mesSelecionado = filtroMesInput.value; 
    if (!mesSelecionado) return;

    const partes = mesSelecionado.split('-');
    const ano = parseInt(partes[0]);
    const mes = parseInt(partes[1]);

    const dataInicio = `${mesSelecionado}-01`;
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const dataFim = `${mesSelecionado}-${String(ultimoDia).padStart(2, '0')}`;

    const { data, error } = await supabaseClient
        .from('agendamentos')
        .select('*')
        .gte('data', dataInicio)
        .lte('data', dataFim)
        .order('data', { ascending: true })
        .order('horario', { ascending: true });

    if (error) {
        console.error("Erro ao carregar dados:", error.message);
        return;
    }

    const tabela = document.getElementById('tabelaCorpo');
    if (!tabela) return;
    
    tabela.innerHTML = '';
    let faturamentoMensal = 0;

    // Objeto para acumular métricas do gráfico e da legenda
    // Inicializa com base no que está cadastrado no CONFIG_BARBEARIA
    const metricasServicos = {};
    CONFIG_BARBEARIA.servicos.forEach(s => {
        metricasServicos[s.nome] = { qtd: 0, faturamento: 0 };
    });

    if (!data || data.length === 0) {
        tabela.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-stone-500 font-medium">Nenhum agendamento para este mês.</td></tr>`;
        document.getElementById('faturamentoTotal').innerText = `R$ 0,00`;
        renderizarGraficoELegetas(metricasServicos);
        return;
    }

    const hojeStr = new Date().toISOString().split('T')[0];
    const proximos = [];
    const passados = [];

    data.forEach(ag => {
        const servicosDoAgendamento = ag.servico ? ag.servico.split(', ') : [];
        let valorTotalAgendamento = 0;
        let detalhesServicosArray = [];

        servicosDoAgendamento.forEach(nomeServico => {
            const servicoConfig = CONFIG_BARBEARIA.servicos.find(s => s.nome === nomeServico);
            if (servicoConfig) {
                faturamentoMensal += servicoConfig.preco;
                valorTotalAgendamento += servicoConfig.preco;
                
                // Acumula para as estatísticas do gráfico
                if (metricasServicos[nomeServico]) {
                    metricasServicos[nomeServico].qtd += 1;
                    metricasServicos[nomeServico].faturamento += servicoConfig.preco;
                }

                detalhesServicosArray.push(`${nomeServico} (R$ ${servicoConfig.preco})`);
            } else {
                detalhesServicosArray.push(`${nomeServico} (Preço n/d)`);
            }
        });

        // Guarda as informações calculadas direto no objeto do agendamento para usar na expansão
        ag.detalhesCalculados = detalhesServicosArray.join('<br>');
        ag.valorTotalCalculado = valorTotalAgendamento;

        if (ag.data < hojeStr) {
            passados.push(ag);
        } else {
            proximos.push(ag);
        }
    });

    // Função auxiliar para criar as linhas principais e expandíveis
    function injetarLinhasTabela(listaAgendamentos, ehPassado) {
        listaAgendamentos.forEach((ag, index) => {
            const dataFormatada = ag.data.split('-').reverse().join('/');
            const idExpansao = `detalhe-${ehPassado ? 'passado' : 'futuro'}-${index}`;
            
            const trPrincipal = document.createElement('tr');
            trPrincipal.className = `cursor-pointer transition-colors border-b border-stone-900/50 ${
                ehPassado 
                ? "opacity-50 bg-stone-950/10 hover:opacity-80" 
                : "hover:bg-stone-900/40"
            }`;
            
            // Evento de clique para abrir/fechar os detalhes
            trPrincipal.onclick = () => {
                const painel = document.getElementById(idExpansao);
                painel.classList.toggle('hidden');
            };

            trPrincipal.innerHTML = `
                <td class="p-4 font-medium ${ehPassado ? 'text-stone-400 line-through' : 'text-stone-200'} flex items-center space-x-2">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 text-stone-500 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7" />
                    </svg>
                    <span>${ag.nome}</span>
                </td>
                <td class="p-4 text-xs text-stone-400 truncate max-w-[150px]">${ag.servico}</td>
                <td class="p-4 text-stone-400 text-sm">${dataFormatada}</td>
                <td class="p-4 font-semibold text-sm ${ehPassado ? 'text-stone-500' : 'text-amber-500'}">
                    ${ag.horario}
                </td>
            `;
            tabela.appendChild(trPrincipal);

            // LINHA DE EXPANSÃO (Oculta por padrão)
            const trDetalhe = document.createElement('tr');
            trDetalhe.id = idExpansao;
            trDetalhe.className = "hidden bg-stone-950/60 border-b border-stone-900";
            trDetalhe.innerHTML = `
                <td colspan="4" class="p-4 text-xs text-stone-300">
                    <div class="bg-stone-900/40 p-3 rounded-lg border border-stone-800/60 space-y-2">
                        <p class="font-semibold text-amber-500 uppercase tracking-wider text-[10px]">Detalhamento do Agendamento:</p>
                        <div class="leading-relaxed font-mono text-stone-400">
                            ${ag.detalhesCalculados}
                        </div>
                        <div class="border-t border-stone-800/80 pt-2 flex justify-between items-center text-sm font-bold">
                            <span class="text-stone-400 font-sans">Valor Total:</span>
                            <span class="text-emerald-400">R$ ${ag.valorTotalCalculado.toFixed(2).replace('.', ',')}</span>
                        </div>
                    </div>
                </td>
            `;
            tabela.appendChild(trDetalhe);
        });
    }

    // Renderiza Próximos
    injetarLinhasTabela(proximos, false);

    // Separador se houver passados
    if (passados.length > 0 && proximos.length > 0) {
        const trSeparador = document.createElement('tr');
        trSeparador.className = "bg-stone-950/80";
        trSeparador.innerHTML = `<td colspan="4" class="p-2 text-center text-[10px] uppercase font-bold tracking-widest text-stone-600 border-y border-stone-900">Agendamentos Concluídos</td>`;
        tabela.appendChild(trSeparador);
    }

    // Renderiza Passados
    injetarLinhasTabela(passados, true);

    // Atualiza cabeçalho financeiro e desenha os gráficos
    document.getElementById('faturamentoTotal').innerText = `R$ ${faturamentoMensal.toFixed(2).replace('.', ',')}`;
    renderizarGraficoELegetas(metricasServicos);
}

// --- NOVA FUNÇÃO PARA RENDERIZAR A ROSCA E A LEGENDA LATERAL ---
function renderizarGraficoELegetas(metricas) {
    const legendaContainer = document.getElementById('legendaGrafico');
    if (!legendaContainer) return;
    
    legendaContainer.innerHTML = '';

    const labels = [];
    const dadosFaturamento = [];
    
    // Cores sofisticadas em degradê dark para combinar com o design stone
    const coresGerais = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6'];
    let indexCor = 0;

    Object.keys(metricas).forEach(nomeServico => {
        const item = metricas[nomeServico];
        labels.push(nomeServico);
        dadosFaturamento.push(item.faturamento);

        const corAtual = coresGerais[indexCor % coresGerais.length];
        indexCor++;

        // Injeta a legenda lateral com os valores totais em reais e quantidades
        const divLegenda = document.createElement('div');
        divLegenda.className = "flex items-center space-x-3 p-2 bg-stone-950 border border-stone-850 rounded-lg";
        divLegenda.innerHTML = `
            <div class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: ${corAtual}"></div>
            <div class="flex flex-col min-w-0">
                <span class="text-stone-300 font-medium truncate text-xs">${nomeServico}</span>
                <span class="text-stone-500 text-[11px] font-mono">
                    ${item.qtd}x serviço(s) • <span class="text-stone-400">R$ ${item.faturamento.toFixed(2)}</span>
                </span>
            </div>
        `;
        legendaContainer.appendChild(divLegenda);
    });

    // Lógica do Chart.js para desenhar a rosca no Canvas
    const ctx = document.getElementById('graficoServicos');
    if (!ctx) return;

    if (meuGrafico) {
        meuGrafico.destroy(); // Limpa o gráfico anterior se houver para evitar fantasmas na tela
    }

    // Se não houver faturamento nenhum no mês, desenha uma rosca cinza vazia de placeholder
    const temFaturamento = dadosFaturamento.reduce((a, b) => a + b, 0) > 0;

    meuGrafico = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: temFaturamento ? labels : ['Sem dados'],
            datasets: [{
                data: temFaturamento ? dadosFaturamento : [1],
                backgroundColor: temFaturamento ? coresGerais.slice(0, labels.length) : ['#292524'],
                borderWidth: 0,
                weight: 0.5
            }]
        },
        options: {
            plugins: {
                legend: { display: false }, // Desliga a legenda nativa feia deles
                tooltip: {
                    enabled: temFaturamento,
                    callbacks: {
                        label: function(context) {
                            return ` Faturamento: R$ ${context.raw.toFixed(2)}`;
                        }
                    }
                }
            },
            cutout: '75%', // Deixa a rosca bem fina e elegante
            responsive: true,
            maintainAspectRatio: true
        }
    });
}

async function deslogar() {
    await supabaseClient.auth.signOut();
    verificarSessao();
}